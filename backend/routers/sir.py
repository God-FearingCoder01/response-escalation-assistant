from base64 import b64decode
from typing import Literal
from pydantic import BaseModel, Field
from sqlalchemy import update
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from sqlmodel import Session, select, col

from backend.database import engine, sir_schema_ready
from backend.models import (
    Company,
    ShiftConfig,
    ShiftConfigCreate,
    ShiftConfigRead,
    ShiftConfigUpdate,
    EscalationTarget,
    EscalationTargetCreate,
    EscalationTargetRead,
    ShiftIssue,
    ShiftIssueCreate,
    ShiftIssueRead,
    ShiftIssueUpdate,
)
from backend.security import get_current_company, require_admin, require_agent_session

router = APIRouter(tags=["Shift Issue Register"], dependencies=[Depends(require_agent_session)])

class ReportingSettings(BaseModel):
    reporting_week_start: Literal["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    logo_url: str | None = Field(default=None, max_length=4194330)


@router.get("/sir/reporting", response_model=ReportingSettings)
def get_reporting(company: Company = Depends(get_current_company)):
    with Session(engine) as session:
        return session.get(Company, company.id)


@router.put("/sir/reporting", response_model=ReportingSettings, dependencies=[Depends(require_admin)])
def save_reporting(payload: ReportingSettings, company: Company = Depends(get_current_company)):
    with Session(engine) as session:
        row = session.get(Company, company.id)
        if "logo_url" in payload.model_fields_set:
            logo = payload.logo_url
            if logo and logo != row.logo_url:
                header, _, data = logo.partition(",")
                signature = {"data:image/png;base64": b"\x89PNG\r\n\x1a\n",
                             "data:image/jpeg;base64": b"\xff\xd8\xff"}.get(header)
                try:
                    image = b64decode(data, validate=True)
                except ValueError:
                    image = b""
                if not signature or not image.startswith(signature) or len(image) > 3 * 1024 * 1024:
                    raise HTTPException(422, "Use a PNG or JPEG up to 3 MB.")
            row.logo_url = logo or None
        row.reporting_week_start = payload.reporting_week_start
        row.updated_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(row)
        return row


@router.get("/sir/shifts", response_model=List[ShiftConfigRead])
def list_sir_shifts(company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        query = select(ShiftConfig).where(ShiftConfig.company_id == cid).order_by(col(ShiftConfig.id).asc())
        return session.exec(query).all()


@router.post("/sir/shifts", response_model=ShiftConfigRead, dependencies=[Depends(require_admin)])
def create_sir_shift(payload: ShiftConfigCreate, company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        now = datetime.now(timezone.utc)
        shift = ShiftConfig(
            name=payload.name.strip(),
            start_time=payload.start_time.strip(),
            end_time=payload.end_time.strip(),
            is_active=payload.is_active,
            company_id=cid,
            created_at=now,
            updated_at=now,
        )
        session.add(shift)
        session.commit()
        session.refresh(shift)
        return shift


@router.put("/sir/shifts/{shift_id}", response_model=ShiftConfigRead, dependencies=[Depends(require_admin)])
def update_sir_shift(shift_id: int, incoming: ShiftConfigUpdate, company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        existing = session.get(ShiftConfig, shift_id)
        if not existing or existing.company_id != cid:
            raise HTTPException(status_code=404, detail="Shift configuration not found")
        if incoming.name is not None:
            existing.name = incoming.name.strip()
        if incoming.start_time is not None:
            existing.start_time = incoming.start_time.strip()
        if incoming.end_time is not None:
            existing.end_time = incoming.end_time.strip()
        if incoming.is_active is not None:
            existing.is_active = incoming.is_active
        existing.updated_at = datetime.now(timezone.utc)
        session.add(existing)
        session.commit()
        session.refresh(existing)
        return existing


@router.delete("/sir/shifts/{shift_id}", dependencies=[Depends(require_admin)])
def delete_sir_shift(shift_id: int, company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        existing = session.get(ShiftConfig, shift_id)
        if not existing or existing.company_id != cid:
            raise HTTPException(status_code=404, detail="Shift configuration not found")
        session.delete(existing)
        session.commit()
    return {"ok": True, "message": "Shift configuration deleted"}


@router.get("/sir/targets", response_model=List[EscalationTargetRead])
def list_sir_targets(company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        query = select(EscalationTarget).where(EscalationTarget.company_id == cid).order_by(col(EscalationTarget.id).asc())
        return session.exec(query).all()


@router.post("/sir/targets", response_model=EscalationTargetRead, dependencies=[Depends(require_admin)])
def create_sir_target(payload: EscalationTargetCreate, company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        now = datetime.now(timezone.utc)
        target = EscalationTarget(
            name=payload.name.strip(),
            company_id=cid,
            created_at=now,
            updated_at=now,
        )
        session.add(target)
        session.commit()
        session.refresh(target)
        return target


@router.delete("/sir/targets/{target_id}", dependencies=[Depends(require_admin)])
def delete_sir_target(target_id: int, company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        existing = session.get(EscalationTarget, target_id)
        if not existing or existing.company_id != cid:
            raise HTTPException(status_code=404, detail="Escalation target not found")
        session.delete(existing)
        session.commit()
    return {"ok": True, "message": "Escalation target deleted"}


def require_sir_schema():
    if not sir_schema_ready():
        raise HTTPException(503, "SIR unavailable. Ask an administrator to check the database migrations.")


@router.get("/sir/issues", response_model=List[ShiftIssueRead], dependencies=[Depends(require_sir_schema)])
def list_sir_issues(company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        return session.exec(
            select(ShiftIssue)
            .where(ShiftIssue.company_id == cid)
            .order_by(col(ShiftIssue.created_at).desc())
        ).all()


@router.post("/sir/issues", response_model=ShiftIssueRead, dependencies=[Depends(require_sir_schema)])
def create_sir_issue(
    payload: ShiftIssueCreate,
    company: Company = Depends(get_current_company),
    authenticated_agent: dict = Depends(require_agent_session),
):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        now = datetime.now(timezone.utc)
        
        # The company row serializes concurrent writers in the issue transaction.
        counter = Company.__table__.c.last_sir_number
        number = session.execute(
            update(Company.__table__).where(Company.id == cid)
            .values(last_sir_number=counter + 1)
            .returning(counter)
        ).scalar_one()
        ref_no = f"SIR-{number}"

        issue = ShiftIssue(
            reference_no=ref_no,
            resolved_at=now if payload.status == "Resolved" else None,
            title=payload.title.strip(),
            time_noticed=payload.time_noticed.strip(),
            description=payload.description.strip(),
            actions_taken=payload.actions_taken.strip(),
            customer_response=payload.customer_response.strip() if payload.customer_response else None,
            status=payload.status or "Ongoing",
            escalated_to=payload.escalated_to.strip() if payload.escalated_to else "None",
            additional_notes=payload.additional_notes.strip() if payload.additional_notes else None,
            carry_forward=payload.carry_forward,
            next_shift_instructions=payload.next_shift_instructions.strip() if payload.next_shift_instructions else None,
            logged_by_name=authenticated_agent["agent_name"],
            logged_by_initials=authenticated_agent["agent_initials"],
            shift_name=payload.shift_name,
            company_id=cid,
            created_at=now,
            updated_at=now,
        )
        session.add(issue)
        session.commit()
        session.refresh(issue)
        return issue


@router.put("/sir/issues/{issue_id}", response_model=ShiftIssueRead, dependencies=[Depends(require_sir_schema)])
def update_sir_issue(issue_id: int, incoming: ShiftIssueUpdate, company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        existing = session.get(ShiftIssue, issue_id)
        if not existing or existing.company_id != cid:
            raise HTTPException(status_code=404, detail="Shift issue not found")

        if incoming.version is None:
            raise HTTPException(428, "Reload the register before editing this issue.")
        nullable = {"customer_response", "additional_notes", "next_shift_instructions", "shift_name"}
        changes = {}
        for key, value in incoming.model_dump(exclude_unset=True, exclude={"version"}).items():
            if isinstance(value, str):
                value = value.strip()
            if key in nullable:
                value = value or None
            elif value is None or value == "":
                raise HTTPException(422, f"{key} cannot be empty")
            changes[key] = value
        if changes.get("carry_forward") is False:
            changes["next_shift_instructions"] = None
        now = datetime.now(timezone.utc)
        if "status" in changes and changes["status"] != existing.status:
            changes["resolved_at"] = now if changes["status"] == "Resolved" else None

        # Check and increment in one statement so simultaneous edits cannot both succeed.
        result = session.execute(
            update(ShiftIssue)
            .where(ShiftIssue.id == issue_id, ShiftIssue.company_id == cid, ShiftIssue.version == incoming.version)
            .values(**changes, updated_at=now, version=incoming.version + 1)
            .execution_options(synchronize_session=False)
        )
        if result.rowcount != 1:
            raise HTTPException(409, "Another agent updated this issue. Review the latest version before saving.")
        session.refresh(existing)
        saved = ShiftIssueRead.model_validate(existing)
        session.commit()
        return saved


@router.delete("/sir/issues/{issue_id}", dependencies=[Depends(require_sir_schema)])
def delete_sir_issue(issue_id: int, company: Company = Depends(get_current_company)):
    cid = company.id if company and company.id else 1
    with Session(engine) as session:
        existing = session.get(ShiftIssue, issue_id)
        if not existing or existing.company_id != cid:
            raise HTTPException(status_code=404, detail="Shift issue not found")
        session.delete(existing)
        session.commit()
    return {"ok": True, "message": "Shift issue deleted"}
