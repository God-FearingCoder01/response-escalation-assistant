from sqlalchemy import Column, Index, Integer
from datetime import datetime, timezone
from typing import Optional

from sqlmodel import Field, SQLModel


def get_utc_now() -> datetime:
    return datetime.now(timezone.utc)


class CompanyBase(SQLModel):
    name: str = Field(index=True)
    slug: str = Field(unique=True, index=True)
    is_active: bool = True
    reporting_week_start: str = Field(default="Monday")
    logo_url: Optional[str] = None


class Company(CompanyBase, table=True):
    # The counter belongs to issue allocation only. Normal company queries must
    # also work while a deployment is awaiting the SIR migration.
    __table_args__ = (Column("last_sir_number", Integer, nullable=False, server_default="1000"),)
    __mapper_args__ = {"exclude_properties": ["last_sir_number"]}
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class CompanyCreate(CompanyBase):
    pass


class CompanyUpdate(SQLModel):
    name: Optional[str] = None
    slug: Optional[str] = None
    is_active: Optional[bool] = None
    reporting_week_start: Optional[str] = None
    logo_url: Optional[str] = None


class CompanyRead(CompanyBase):
    id: int
    created_at: datetime
    updated_at: datetime


class TemplateBase(SQLModel):
    name: str
    body: str
    category_type: str = "tech_escalation"  # "tech_escalation" or "customer_reply"
    category: Optional[str] = None
    subcategory: Optional[str] = None
    placeholder_config: Optional[str] = None  # JSON string of custom placeholder input configs
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class Template(TemplateBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class TemplateCreate(TemplateBase):
    company_id: int = 1


class TemplateUpdate(SQLModel):
    name: Optional[str] = None
    body: Optional[str] = None
    category_type: Optional[str] = None
    category: Optional[str] = None
    subcategory: Optional[str] = None
    placeholder_config: Optional[str] = None
    company_id: Optional[int] = None


class TemplateRead(TemplateBase):
    id: int
    created_at: datetime
    updated_at: datetime


class AgentBase(SQLModel):
    agent_name: str
    agent: Optional[str] = None
    agent_initials: str
    is_admin: bool = False
    is_active: bool = Field(default=True, nullable=False)
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class Agent(AgentBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    pin: Optional[str] = Field(default=None, nullable=True)
    token_version: int = Field(default=1, nullable=False, sa_column_kwargs={"server_default": "1"})
    # Position on the Welcome screen (lowest first); set by administrators.
    sort_order: int = Field(default=0, nullable=False, sa_column_kwargs={"server_default": "0"})
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class AuthAttemptState(SQLModel, table=True):
    """Persistent throttling state for PIN authentication attempts."""
    key: str = Field(primary_key=True, max_length=64)
    failed_attempts: int = Field(default=0, nullable=False)
    window_started_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    blocked_until: Optional[datetime] = None


class AgentCreate(AgentBase):
    pin: Optional[str] = None
    company_id: int = 1


class AgentUpdate(SQLModel):
    agent_name: Optional[str] = None
    agent: Optional[str] = None
    agent_initials: Optional[str] = None
    is_admin: Optional[bool] = None
    is_active: Optional[bool] = None
    pin: Optional[str] = None
    company_id: Optional[int] = None


class AgentRead(AgentBase):
    id: int
    sort_order: int = 0
    created_at: datetime
    updated_at: datetime


class MonthlyTimetable(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="company.id", index=True)
    year: int = Field(index=True)
    month: int = Field(index=True)
    source_filename: str
    uploaded_by: str
    schedules_json: str
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class SuggestionBase(SQLModel):
    name: str
    body: str
    category_type: str = "tech_escalation"  # "tech_escalation" or "customer_reply"
    category: Optional[str] = None
    subcategory: Optional[str] = None
    suggested_by_name: str
    suggested_by_initials: str
    status: str = "pending"  # "pending", "approved", "rejected"
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class Suggestion(SuggestionBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class SuggestionCreate(SuggestionBase):
    company_id: int = 1


class SuggestionUpdate(SQLModel):
    name: Optional[str] = None
    body: Optional[str] = None
    category_type: Optional[str] = None
    category: Optional[str] = None
    subcategory: Optional[str] = None
    status: Optional[str] = None
    company_id: Optional[int] = None


class SuggestionRead(SuggestionBase):
    id: int
    created_at: datetime
    updated_at: datetime


class Favorite(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(default=1, foreign_key="company.id", index=True)
    agent_initials: str = Field(index=True)
    template_id: int = Field(index=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class UsageHistory(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(default=1, foreign_key="company.id", index=True)
    agent_initials: str = Field(index=True)
    template_id: int = Field(index=True)
    copied_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class PrivateNoteBase(SQLModel):
    name: str
    body: str
    category_type: str = "customer_reply"  # "tech_escalation" or "customer_reply"
    category: Optional[str] = "Personal Notes"
    subcategory: Optional[str] = None
    placeholder_config: Optional[str] = None
    use_count: int = 0
    submitted_as_suggestion: bool = False
    agent_initials: Optional[str] = Field(default="SA", index=True)
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class PrivateNote(PrivateNoteBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class PrivateNoteCreate(PrivateNoteBase):
    company_id: int = 1


class PrivateNoteUpdate(SQLModel):
    name: Optional[str] = None
    body: Optional[str] = None
    category_type: Optional[str] = None
    category: Optional[str] = None
    subcategory: Optional[str] = None
    placeholder_config: Optional[str] = None
    use_count: Optional[int] = None
    submitted_as_suggestion: Optional[bool] = None


class PrivateNoteRead(PrivateNoteBase):
    id: int
    created_at: datetime
    updated_at: datetime



class SuperAdminBase(SQLModel):
    email: str = Field(index=True)


class SuperAdmin(SuperAdminBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    pin: str
    reset_token: Optional[str] = None
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class SuperAdminRead(SuperAdminBase):
    id: int
    updated_at: datetime


class SupportRequestBase(SQLModel):
    org_name: str
    requester_name: str
    contact_email: str
    request_type: str = "new_org_url"  # "new_org_url", "credential_reset", "technical_support"
    details: str
    status: str = "pending"  # "pending", "resolved"


class SupportRequest(SupportRequestBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class SupportRequestCreate(SupportRequestBase):
    pass


class SupportRequestUpdate(SQLModel):
    status: Optional[str] = None


class SupportRequestRead(SupportRequestBase):
    id: int
    created_at: datetime
    updated_at: datetime


# --- SHIFT ISSUE REGISTER (SIR) MODELS ---

class ShiftConfigBase(SQLModel):
    name: str
    start_time: str = "07:00"  # HH:mm format
    end_time: str = "15:00"    # HH:mm format (can span overnight e.g. 23:00 to 07:00)
    is_active: bool = True
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class ShiftConfig(ShiftConfigBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class ShiftConfigCreate(ShiftConfigBase):
    company_id: int = 1


class ShiftConfigUpdate(SQLModel):
    name: Optional[str] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    is_active: Optional[bool] = None


class ShiftConfigRead(ShiftConfigBase):
    id: int
    created_at: datetime
    updated_at: datetime


class EscalationTargetBase(SQLModel):
    name: str
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class EscalationTarget(EscalationTargetBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class EscalationTargetCreate(EscalationTargetBase):
    company_id: int = 1


class EscalationTargetRead(EscalationTargetBase):
    id: int
    created_at: datetime
    updated_at: datetime


class ShiftIssueBase(SQLModel):
    title: str
    time_noticed: str
    description: str
    actions_taken: str
    customer_response: Optional[str] = None
    status: str = "Ongoing"  # "Resolved", "Ongoing", "Monitoring"
    escalated_to: str = "None"
    additional_notes: Optional[str] = None
    carry_forward: bool = False
    next_shift_instructions: Optional[str] = None
    logged_by_name: str
    logged_by_initials: str
    shift_name: Optional[str] = None
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class ShiftIssue(ShiftIssueBase, table=True):
    version: int = Field(default=1, nullable=False, sa_column_kwargs={"server_default": "1"})
    resolved_at: Optional[datetime] = None
    __table_args__ = (Index("uq_sir_company_reference", "company_id", "reference_no", unique=True),)
    id: Optional[int] = Field(default=None, primary_key=True)
    reference_no: Optional[str] = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class ShiftIssueCreate(ShiftIssueBase):
    company_id: int = 1


class ShiftIssueUpdate(SQLModel):
    version: Optional[int] = Field(default=None, ge=1)
    shift_name: Optional[str] = None
    title: Optional[str] = None
    time_noticed: Optional[str] = None
    description: Optional[str] = None
    actions_taken: Optional[str] = None
    customer_response: Optional[str] = None
    status: Optional[str] = None
    escalated_to: Optional[str] = None
    additional_notes: Optional[str] = None
    carry_forward: Optional[bool] = None
    next_shift_instructions: Optional[str] = None


class ShiftIssueRead(ShiftIssueBase):
    version: int
    resolved_at: Optional[datetime] = None
    id: int
    reference_no: str
    created_at: datetime
    updated_at: datetime


class AgentUserDataBase(SQLModel):
    agent_initials: str = Field(index=True)
    company_id: int = Field(default=1, foreign_key="company.id", index=True)
    favorites_json: str = Field(default="[]")
    recently_used_json: str = Field(default="[]")
    usage_counts_json: str = Field(default="{}")
    usage_date: str = Field(default="")
    private_notes_json: str = Field(default="[]")
    translation_history_json: str = Field(default="[]")
    custom_categories_json: str = Field(default="[]")


class AgentUserData(AgentUserDataBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class AgentUserDataRead(AgentUserDataBase):
    id: int
    created_at: datetime
    updated_at: datetime


class PrivateNoteCategoryBase(SQLModel):
    name: str = Field(index=True)
    agent_initials: str = Field(index=True)
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class PrivateNoteCategory(PrivateNoteCategoryBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class PrivateNoteCategoryCreate(SQLModel):
    name: str
    agent_initials: Optional[str] = None


class PrivateNoteCategoryRead(PrivateNoteCategoryBase):
    id: int
    created_at: datetime


class GlobalVariableBase(SQLModel):
    name: str = Field(index=True)  # e.g., "Live Chat"
    key: str = Field(index=True)  # e.g., "live_chat"
    value: str  # e.g., "Live Chat"
    category: str = Field(default="Contact Information")  # e.g. "Contact Information", "Company Information"
    description: Optional[str] = None
    value_type: str = Field(default="text")  # "text", "phone", "email", "url"
    is_active: bool = Field(default=True, nullable=False)
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class GlobalVariable(GlobalVariableBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class GlobalVariableCreate(GlobalVariableBase):
    company_id: int = 1


class GlobalVariableUpdate(SQLModel):
    name: Optional[str] = None
    key: Optional[str] = None
    value: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    value_type: Optional[str] = None
    is_active: Optional[bool] = None
    company_id: Optional[int] = None


class GlobalVariableRead(GlobalVariableBase):
    id: int
    created_at: datetime
    updated_at: datetime


class ExtractionRuleBase(SQLModel):
    name: str = Field(index=True)  # e.g., "Transaction Reference"
    result_field: str = Field(index=True)  # e.g., "reference_number"
    extraction_method: str = Field(default="regex")  # "regex", "pattern", "keyword"
    pattern: str  # e.g., "MP\d{6}\.\d{4}\.T\d{7}"
    description: Optional[str] = None
    is_enabled: bool = Field(default=True, nullable=False)
    company_id: int = Field(default=1, foreign_key="company.id", index=True)


class ExtractionRule(ExtractionRuleBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=get_utc_now, nullable=False)
    updated_at: datetime = Field(default_factory=get_utc_now, nullable=False)


class ExtractionRuleCreate(ExtractionRuleBase):
    company_id: int = 1


class ExtractionRuleUpdate(SQLModel):
    name: Optional[str] = None
    result_field: Optional[str] = None
    extraction_method: Optional[str] = None
    pattern: Optional[str] = None
    description: Optional[str] = None
    is_enabled: Optional[bool] = None
    company_id: Optional[int] = None


class ExtractionRuleRead(ExtractionRuleBase):
    id: int
    created_at: datetime
    updated_at: datetime

