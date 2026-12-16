from __future__ import annotations
from typing import Optional
from pydantic import BaseModel, Field


DEFAULT_MODEL = "qwen/qwen3.8-27b"


class Experience(BaseModel):
    id: str = ""
    role: str = ""
    company: str = ""
    location: str = ""
    start: str = ""
    end: str = ""
    bullets: list[str] = Field(default_factory=list)
    # Master-resume bullets that are hidden from the current tailored version.
    hidden_bullets: list[int] = Field(default_factory=list)


class Education(BaseModel):
    id: str = ""
    school: str = ""
    degree: str = ""
    field: str = ""
    start: str = ""
    end: str = ""
    notes: str = ""


class Project(BaseModel):
    id: str = ""
    name: str = ""
    link: str = ""
    description: str = ""
    bullets: list[str] = Field(default_factory=list)
    hidden_bullets: list[int] = Field(default_factory=list)


class Certification(BaseModel):
    id: str = ""
    name: str = ""
    issuer: str = ""
    date: str = ""
    link: str = ""
    notes: str = ""


class CustomSection(BaseModel):
    id: str = ""
    title: str = ""
    items: list[str] = Field(default_factory=list)
    hidden: bool = False


class Resume(BaseModel):
    name: str = ""
    title: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    linkedin: str = ""
    github: str = ""
    website: str = ""
    links: list[str] = Field(default_factory=list)
    summary: str = ""
    skills: list[str] = Field(default_factory=list)
    experience: list[Experience] = Field(default_factory=list)
    education: list[Education] = Field(default_factory=list)
    projects: list[Project] = Field(default_factory=list)
    certifications: list[Certification] = Field(default_factory=list)
    achievements: list[str] = Field(default_factory=list)
    customSections: list[CustomSection] = Field(default_factory=list)


class BulletSuggestion(BaseModel):
    exp_index: int
    bullet_index: int
    original: str
    suggested: str
    reason: str = ""
    keywords: list[str] = Field(default_factory=list)
    safety: str = "ok"  # ok | flagged
    safety_notes: list[str] = Field(default_factory=list)


class ScoreBreakdown(BaseModel):
    label: str
    score: int
    max: int = 100
    weight: int = 0  # percent of the total score
    detail: str = ""


class TailorRequest(BaseModel):
    resume: Resume
    job_description: str = ""
    model: str = DEFAULT_MODEL
    # Per-request key (sent from the browser, never stored server-side).
    # Env GROQ_API_KEY is used when this is empty.
    groq_api_key: Optional[str] = None


class ScoreRequest(BaseModel):
    resume: Resume
    job_description: Optional[str] = None


class UrlRequest(BaseModel):
    url: str


class ImportTextRequest(BaseModel):
    text: str
    model: str = DEFAULT_MODEL
    groq_api_key: Optional[str] = None


class AgentResult(BaseModel):
    suggestions: list[BulletSuggestion] = Field(default_factory=list)
    summary_suggestion: Optional[str] = None
    matched_keywords: list[str] = Field(default_factory=list)
    missing_keywords: list[str] = Field(default_factory=list)
    jd_title: str = ""
    jd_skills: list[str] = Field(default_factory=list)
    jd_required_skills: list[str] = Field(default_factory=list)
    jd_preferred_skills: list[str] = Field(default_factory=list)
    jd_seniority: str = ""
    jd_years: Optional[int] = None
    format_score: int = 0
    match_score: Optional[int] = None
    format_breakdown: list[ScoreBreakdown] = Field(default_factory=list)
    match_breakdown: list[ScoreBreakdown] = Field(default_factory=list)
    extracted_text: str = ""
    agent_mode: str = "local"  # groq | local-fallback
    steps: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class ImportResult(BaseModel):
    resume: Resume
    mode: str = "local-fallback"  # groq | local-fallback
    warnings: list[str] = Field(default_factory=list)


class AIBuilderMessage(BaseModel):
    role: str = "user"  # user | assistant
    content: str = ""


class AIBuilderRequest(BaseModel):
    resume: Resume
    job_description: str = ""
    messages: list[AIBuilderMessage] = Field(default_factory=list)
    design: "DesignState" = Field(default_factory=lambda: DesignState())
    model: str = DEFAULT_MODEL
    groq_api_key: Optional[str] = None


class AIBuilderResult(BaseModel):
    reply: str = ""
    questions: list[str] = Field(default_factory=list)
    # Proposed edits from chat. Nothing is applied until the user says yes.
    actions: list["AICommandAction"] = Field(default_factory=list)
    mode: str = "local-fallback"  # groq | local-fallback
    warnings: list[str] = Field(default_factory=list)


class DesignState(BaseModel):
    """The browser's current design settings, sent so commands can edit them."""
    section_order: list[str] = Field(
        default_factory=lambda: ["summary", "skills", "experience", "education"])
    hidden_sections: list[str] = Field(default_factory=list)
    density: str = "normal"
    font: str = "auto"
    heading: str = "auto"
    accent: str = "auto"


class AICommandAction(BaseModel):
    """One reviewable edit. The browser applies it only when the user says so."""
    kind: str  # summary | title | contact | skills | bullet | section_order |
    #            hidden_sections | density | font | heading | accent
    label: str = ""
    text: str = ""
    field: str = ""  # contact field: linkedin | email | phone | location
    items: list[str] = Field(default_factory=list)
    exp_index: int = -1
    project_index: int = -1
    bullet_index: int = -1  # -1 means add a new bullet
    order: list[str] = Field(default_factory=list)
    hidden: list[str] = Field(default_factory=list)
    value: str = ""
    flagged: bool = False
    notes: list[str] = Field(default_factory=list)


class AICommandRequest(BaseModel):
    resume: Resume
    command: str = ""
    job_description: str = ""
    design: DesignState = Field(default_factory=DesignState)
    model: str = DEFAULT_MODEL
    groq_api_key: Optional[str] = None


class AICommandResult(BaseModel):
    reply: str = ""
    actions: list[AICommandAction] = Field(default_factory=list)
    mode: str = "local-fallback"  # groq | local-fallback
    warnings: list[str] = Field(default_factory=list)


class LatexRequest(BaseModel):
    resume: Resume
    # "compact" tightens the LaTeX spacing so the resume fits fewer pages.
    density: str = "normal"  # compact | normal | relaxed
    hidden_sections: list[str] = Field(default_factory=list)


class PdfRequest(BaseModel):
    """Resume + the browser's current design settings for a real PDF download."""
    resume: Resume
    layout: str = "single"  # single | sidebar | banner | timeline | latex
    accent: str = "#0d5c4a"
    soft: str = "#e7f0ec"
    heading: str = "rule"  # rule | band | caps
    font: str = "sans"  # serif | sans
    density: str = "normal"  # compact | normal | relaxed
    section_order: list[str] = Field(
        default_factory=lambda: ["summary", "skills", "experience", "education"])
    hidden_sections: list[str] = Field(default_factory=list)


class LatexExportResult(BaseModel):
    tex: str = ""
    filename: str = "smartcv-resume.tex"
    warnings: list[str] = Field(default_factory=list)


class CoverLetterRequest(BaseModel):
    resume: Resume
    job_description: str = ""
    model: str = DEFAULT_MODEL
    groq_api_key: Optional[str] = None


class CoverLetterResult(BaseModel):
    text: str = ""
    mode: str = "local-fallback"  # groq | local-fallback
    warnings: list[str] = Field(default_factory=list)


# Resolve forward references (AIBuilderRequest -> DesignState, etc.).
AIBuilderRequest.model_rebuild()
AIBuilderResult.model_rebuild()
