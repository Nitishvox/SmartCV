"""Cover letter writer — grounded in facts from the candidate's resume.

Local fallback: plain template, no LLM. It only uses the candidate's own
role, summary, skills and job keywords that already match the resume. With a
Groq key, the model is told to invent nothing; on any failure we fall back
to the local template and say so in `warnings`.
"""
from __future__ import annotations
import os
import re

from ..models import CoverLetterResult, DEFAULT_MODEL, Resume
from . import ats

SYSTEM_PROMPT = """You write a short cover letter for a specific job. Hard rules:
1. Use only facts that appear in the candidate's resume. Never invent employers, metrics, dates, tools, skills or personal stories.
2. You may echo the job's own vocabulary only for skills the candidate already has in their resume or skills list.
3. Write 150-230 words in three short paragraphs. Plain text only: no markdown, no placeholders like [Company].
4. Open with the role, show one or two concrete experiences from the resume, close with a simple call to action.
Reply with the letter text only."""

_COMPANY_LINE_RE = re.compile(r"(?im)^\s*(?:company|organization|employer)\s*[:\-]\s*(.+?)\s*$")
_COMPANY_RE = re.compile(r"\b(?:at|join|joining)\s+([A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,2})")


def company_from_jd(jd: str) -> str:
    m = _COMPANY_LINE_RE.search(jd or "")
    if m:
        return m.group(1)[:60]
    m = _COMPANY_RE.search(jd or "")
    return m.group(1) if m else ""


def _lower_first(text: str) -> str:
    text = text.strip()
    if not text:
        return text
    first_word = text.split()[0]
    if first_word.isupper() and len(first_word) > 1:
        return text  # keep acronyms like "REST" or "SQL"
    return text[0].lower() + text[1:]


def _join_list(items: list[str]) -> str:
    if len(items) <= 1:
        return "".join(items)
    if len(items) == 2:
        return f"{items[0]} and {items[1]}"
    return ", ".join(items[:-1]) + f", and {items[-1]}"


def _local_letter(r: Resume, jd: str) -> CoverLetterResult:
    title, _ = ats.extract_jd_skills(jd)
    _, matched, _, _ = ats.match_score(r, jd)
    own_skills = {s.lower() for s in r.skills}
    matched_skills = [s for s in matched if s in own_skills][:4] or [s for s in r.skills if s.strip()][:4]
    company = company_from_jd(jd)
    role = title or r.title or "this role"

    lines = ["Dear Hiring Manager,", ""]
    opening = f"I am writing to apply for the {role} position"
    opening += f" at {company}." if company else "."
    if r.title:
        opening += f" I work as a {r.title}"
        if r.experience and r.experience[0].company:
            opening += f" at {r.experience[0].company}"
        opening += "."
    lines += [opening, ""]

    if r.summary.strip():
        lines += [r.summary.strip(), ""]

    proof = ""
    if r.experience:
        top = r.experience[0]
        bullets = ats.visible_bullets(top)
        if bullets:
            proof = (f"In my role as {top.role or 'a team member'}"
                     + (f" at {top.company}" if top.company else "")
                     + f", I {_lower_first(bullets[0])}.")
    if matched_skills:
        proof = (proof + " " + f"My hands-on work includes {_join_list(matched_skills)}.").strip()
    if proof:
        lines += [proof, ""]

    lines += [
        "I would welcome the chance to talk about how my experience fits this role. "
        "Thank you for your time and consideration.",
        "",
        "Sincerely,",
        r.name or "",
    ]
    return CoverLetterResult(text="\n".join(lines).strip(), mode="local-fallback")


def write_cover_letter(resume: Resume, job_description: str, model: str, api_key: str | None) -> CoverLetterResult:
    key = api_key or os.getenv("GROQ_API_KEY", "")
    if not key:
        return _local_letter(resume, job_description)
    try:
        from langchain_groq import ChatGroq
        from langchain_core.prompts import ChatPromptTemplate

        llm = ChatGroq(model=model or DEFAULT_MODEL, api_key=key, temperature=0.3, max_tokens=1200)
        prompt = ChatPromptTemplate.from_messages([
            ("system", SYSTEM_PROMPT),
            ("human",
             "CANDIDATE RESUME:\n{resume}\n\nJOB TITLE: {title}\nCOMPANY: {company}\n\nJOB DESCRIPTION:\n{jd}"),
        ])
        out = (prompt | llm).invoke({
            "resume": ats.resume_text(resume)[:8000],
            "title": ats.extract_jd_skills(job_description)[0],
            "company": company_from_jd(job_description),
            "jd": job_description[:5000],
        })
        text = getattr(out, "content", "")
        if not isinstance(text, str):
            text = str(text)
        text = re.sub(r"^```(?:text)?\s*|\s*```$", "", text.strip()).strip()
        if len(text) < 60:
            raise ValueError("empty cover letter")
        return CoverLetterResult(text=text, mode="groq")
    except Exception as exc:  # network/quota — degrade gracefully, never crash
        result = _local_letter(resume, job_description)
        result.warnings.append(f"Groq call failed ({type(exc).__name__}); used the local template.")
        return result
