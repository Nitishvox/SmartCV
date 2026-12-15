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


class Resume(BaseModel):
    name: str = ""
    title: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    linkedin: str = ""
    summary: str = ""
    skills: list[str] = Field(default_factory=list)
    experience: list[Experience] = Field(default_factory=list)
    education: list[Education] = Field(default_factory=list)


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
    model: str = DEFAULT_MODEL
    groq_api_key: Optional[str] = None


class AIBuilderResult(BaseModel):
    reply: str = ""
    questions: list[str] = Field(default_factory=list)
    mode: str = "local-fallback"  # groq | local-fallback
    warnings: list[str] = Field(default_factory=list)


class LatexRequest(BaseModel):
    resume: Resume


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
