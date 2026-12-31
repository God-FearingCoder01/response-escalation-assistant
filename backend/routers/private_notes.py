from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, HTTPException, Depends, Header, Body
from sqlmodel import Session, select, col

from backend.database import engine
from backend.models import (
    Company,
    PrivateNote,
    PrivateNoteCreate,
    PrivateNoteRead,
    PrivateNoteUpdate,
    PrivateNoteCategory,
    PrivateNoteCategoryCreate,
    PrivateNoteCategoryRead,
)
from backend.security import get_current_company, require_agent_session

router = APIRouter(tags=["Private Notes"], dependencies=[Depends(require_agent_session)])


@router.get("/private-notes/categories", response_model=List[PrivateNoteCategoryRead])
def list_private_note_categories(
    authenticated_agent: dict = Depends(require_agent_session),
    company: Company = Depends(get_current_company),
):
    cid = company.id if company and company.id else 1
    agent_initials = authenticated_agent["agent_initials"]
    with Session(engine) as session:
        return session.exec(
            select(PrivateNoteCategory)
            .where(PrivateNoteCategory.company_id == cid)
            .where(PrivateNoteCategory.agent_initials == agent_initials.upper())
            .order_by(col(PrivateNoteCategory.name).asc())
        ).all()


@router.post("/private-notes/categories", response_model=PrivateNoteCategoryRead)
def create_private_note_category(
    payload: PrivateNoteCategoryCreate,
    agent_initials: Optional[str] = Header(None, alias="X-Agent-Initials"),
    company: Company = Depends(get_current_company),
    authenticated_agent: dict = Depends(require_agent_session),
):
    cid = company.id if company and company.id else 1
    init = authenticated_agent["agent_initials"]
    cat_name = payload.name.strip()
    if not cat_name:
        raise HTTPException(status_code=400, detail="Category name cannot be empty")

    with Session(engine) as session:
        existing = session.exec(
            select(PrivateNoteCategory)
            .where(PrivateNoteCategory.company_id == cid)
            .where(PrivateNoteCategory.agent_initials == init)
            .where(PrivateNoteCategory.name == cat_name)
        ).first()
        if existing:
            return existing

        now = datetime.now(timezone.utc)
        db_cat = PrivateNoteCategory(
            name=cat_name,
            agent_initials=init,
            company_id=cid,
            created_at=now,
        )
        session.add(db_cat)
        session.commit()
        session.refresh(db_cat)
        return db_cat


@router.delete("/private-notes/categories/{category_name}")
def delete_private_note_category(
    category_name: str,
    agent_initials: Optional[str] = Header(None, alias="X-Agent-Initials"),
    company: Company = Depends(get_current_company),
    authenticated_agent: dict = Depends(require_agent_session),
):
    cid = company.id if company and company.id else 1
    init = authenticated_agent["agent_initials"]
    with Session(engine) as session:
        cats = session.exec(
            select(PrivateNoteCategory)
            .where(PrivateNoteCategory.company_id == cid)
            .where(PrivateNoteCategory.agent_initials == init)
            .where(PrivateNoteCategory.name == category_name.strip())
        ).all()
        for cat in cats:
            session.delete(cat)
        session.commit()
    return {"ok": True, "message": f"Category '{category_name}' deleted"}


@router.get("/private-notes", response_model=List[PrivateNoteRead])
def list_private_notes(
    authenticated_agent: dict = Depends(require_agent_session),
    company: Company = Depends(get_current_company),
):
    cid = company.id if company and company.id else 1
    agent_initials = authenticated_agent["agent_initials"]
    with Session(engine) as session:
        notes = session.exec(
            select(PrivateNote)
            .where(PrivateNote.company_id == cid)
            .where(PrivateNote.agent_initials == agent_initials.upper())
            .order_by(col(PrivateNote.updated_at).desc())
        ).all()
        today = datetime.now(timezone.utc).date()
        for n in notes:
            if n.updated_at and n.updated_at.date() < today:
                n.use_count = 0
        return notes


@router.post("/private-notes", response_model=PrivateNoteRead)
def create_private_note(
    note: PrivateNoteCreate,
    agent_initials: Optional[str] = Header(None, alias="X-Agent-Initials"),
    company: Company = Depends(get_current_company),
    authenticated_agent: dict = Depends(require_agent_session),
):
    cid = company.id if company and company.id else 1
    init = authenticated_agent["agent_initials"]
    with Session(engine) as session:
        now = datetime.now(timezone.utc)
        db_note = PrivateNote(
            name=note.name,
            body=note.body,
            category_type=note.category_type or "customer_reply",
            category=note.category or "General",
            subcategory=note.subcategory,
            placeholder_config=note.placeholder_config,
            use_count=note.use_count or 0,
            submitted_as_suggestion=note.submitted_as_suggestion or False,
            agent_initials=init,
            company_id=cid,
            created_at=now,
            updated_at=now,
        )
        session.add(db_note)
        session.commit()
        session.refresh(db_note)
        return db_note


@router.put("/private-notes/{note_id}", response_model=PrivateNoteRead)
def update_private_note(
    note_id: int,
    incoming: PrivateNoteUpdate,
    agent_initials: Optional[str] = Header(None, alias="X-Agent-Initials"),
    company: Company = Depends(get_current_company),
    authenticated_agent: dict = Depends(require_agent_session),
):
    cid = company.id if company and company.id else 1
    init = authenticated_agent["agent_initials"]
    with Session(engine) as session:
        existing = session.get(PrivateNote, note_id)
        if not existing or existing.company_id != cid:
            raise HTTPException(status_code=404, detail="Private note not found")
        if existing.agent_initials != init:
            raise HTTPException(status_code=403, detail="Not authorized to edit this private note")
        if incoming.name is not None:
            existing.name = incoming.name
        if incoming.body is not None:
            existing.body = incoming.body
        if incoming.category_type is not None:
            existing.category_type = incoming.category_type
        if incoming.category is not None:
            existing.category = incoming.category
        if incoming.subcategory is not None:
            existing.subcategory = incoming.subcategory
        if incoming.placeholder_config is not None:
            existing.placeholder_config = incoming.placeholder_config
        if incoming.use_count is not None:
            existing.use_count = incoming.use_count
        if incoming.submitted_as_suggestion is not None:
            existing.submitted_as_suggestion = incoming.submitted_as_suggestion
        existing.updated_at = datetime.now(timezone.utc)
        session.add(existing)
        session.commit()
        session.refresh(existing)
        return existing


@router.delete("/private-notes/{note_id}")
def delete_private_note(
    note_id: int,
    agent_initials: Optional[str] = Header(None, alias="X-Agent-Initials"),
    company: Company = Depends(get_current_company),
    authenticated_agent: dict = Depends(require_agent_session),
):
    cid = company.id if company and company.id else 1
    init = authenticated_agent["agent_initials"]
    with Session(engine) as session:
        existing = session.get(PrivateNote, note_id)
        if not existing or existing.company_id != cid:
            raise HTTPException(status_code=404, detail="Private note not found")
        if existing.agent_initials != init:
            raise HTTPException(status_code=403, detail="Not authorized to delete this private note")
        session.delete(existing)
        session.commit()
    return {"ok": True, "message": "Private note deleted"}


@router.post("/private-notes/{note_id}/use", response_model=PrivateNoteRead)
def track_private_note_usage(
    note_id: int,
    company: Company = Depends(get_current_company),
    authenticated_agent: dict = Depends(require_agent_session),
):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        existing = session.get(PrivateNote, note_id)
        if not existing or existing.company_id != cid or existing.agent_initials != authenticated_agent["agent_initials"]:
            raise HTTPException(status_code=404, detail="Private note not found")
        now = datetime.now(timezone.utc)
        if existing.updated_at and existing.updated_at.date() < now.date():
            existing.use_count = 1
        else:
            existing.use_count = (existing.use_count or 0) + 1
        existing.updated_at = now
        session.add(existing)
        session.commit()
        session.refresh(existing)
        return existing


@router.post("/private-notes/import-text")
def import_text_notes(
    notes: List[PrivateNoteCreate],
    identity: dict = Depends(require_agent_session),
):
    """Append a Notepad file in source order, without modifying existing notes."""
    if not 1 <= len(notes) <= 2000 or sum(len(n.body) for n in notes) > 2_097_152:
        raise HTTPException(400, "Import up to 2,000 notes and 2 MB at a time.")
    cid, initials = identity["company_id"], identity["agent_initials"]
    with Session(engine) as session:
        existing = session.exec(select(PrivateNote.body).where(
            PrivateNote.company_id == cid, PrivateNote.agent_initials == initials
        )).all()
        seen = {s.replace("\r\n", "\n").strip() for s in existing}
        added = []
        for note in notes:
            body = note.body.replace("\r\n", "\n").strip()
            if not body or body in seen:
                continue
            seen.add(body)
            item = PrivateNote(company_id=cid, agent_initials=initials, category="General",
                               body=body, name=(note.name.strip() or body.splitlines()[0])[:64])
            session.add(item)
            added.append(item)
        session.flush()
        ids = [item.id for item in added]
        session.commit()
        return {"ids": ids}


@router.post("/private-notes/reshape")
def reshape_note(note_id: int, body: str = Body(...),
                 previous_id: Optional[int] = None, previous_body: Optional[str] = Body(None),
                 left: Optional[str] = Body(None),
                 right: Optional[str] = Body(None),
                 identity: dict = Depends(require_agent_session)):
    """Apply a join or split in one transaction, checking the displayed text."""
    with Session(engine) as session:
        notes = session.exec(select(PrivateNote).where(
            PrivateNote.company_id == identity["company_id"],
            PrivateNote.agent_initials == identity["agent_initials"]
        ).order_by(PrivateNote.created_at, PrivateNote.id).with_for_update()).all()
        index = next((i for i, n in enumerate(notes) if n.id == note_id), None)
        if index is None or notes[index].body != body:
            raise HTTPException(409, "Note changed. Refresh and try again.")
        note = notes[index]
        if previous_id is not None:
            prev = notes[index-1] if index else None
            if not prev or prev.id != previous_id or prev.body != previous_body:
                raise HTTPException(409, "Previous note changed. Refresh and try again.")
            prev.body = prev.body.rstrip() + "\n\n" + body.lstrip()
            prev.updated_at = datetime.now(timezone.utc)
            session.delete(note)
        else:
            if not left or not right or not left.strip() or not right.strip() or left + right != body:
                raise HTTPException(400, "Choose a point between two pieces of text.")
            end = notes[index+1].created_at if index+1 < len(notes) else datetime.now(timezone.utc).replace(tzinfo=note.created_at.tzinfo)
            stamp = note.created_at + (end - note.created_at)/2
            note.body = left.strip()
            note.updated_at = datetime.now(timezone.utc)
            session.add(PrivateNote(company_id=note.company_id, agent_initials=note.agent_initials,
                name=right.strip().splitlines()[0][:64], body=right.strip(), category=note.category,
                category_type=note.category_type, subcategory=note.subcategory, created_at=stamp))
        session.commit()
        return {"ok": True}
