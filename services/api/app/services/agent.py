"""LangGraph tailoring agent.

Graph (deliberately scoped, not a free-roaming agent):
    extract_jd -> gap_analysis -> rewrite_bullets (Groq) -> safety_verify -> score

Every graph run works even with no API key: the local fallback uses
deterministic gap analysis + light template rewrites, and says so in
`agent_mode`. With a Groq key the rewrite step uses LangChain's
ChatGroq with structured JSON output. Hidden master-resume bullets are
never rewritten or scored.
"""
from __future__ import annotations
import json
import os
import re
from typing import TypedDict

from langgraph.graph import StateGraph, END
from ..models import (
    Certification, CustomSection, DEFAULT_MODEL, Education, Experience,
    ImportResult, Project, Resume, BulletSuggestion,
)
from . import ats, safety
from .groq_context import clip, invoke_with_retry
from .import_parser import parse_resume_text


class State(TypedDict, total=False):
    resume: Resume
    jd: str
    model: str
    api_key: str
    jd_title: str
    jd_skills: list[str]
    matched: list[str]
    missing: list[str]
    suggestions: list[BulletSuggestion]
    summary_suggestion: str | None
    steps: list[str]
    warnings: list[str]
    mode: str


# ---------------------------------------------------------------- extract
def extract_jd(state: State) -> State:
    title, skills = ats.extract_jd_skills(state.get("jd", ""))
    state["jd_title"], state["jd_skills"] = title, skills
    state.setdefault("steps", []).append("Read the job description and pulled out its requirements")
    return state


def gap_analysis(state: State) -> State:
    r = state["resume"]
    _, matched, missing, _ = ats.match_score(r, state.get("jd", ""))
    state["matched"], state["missing"] = matched, missing
    state.setdefault("steps", []).append(
        f"Compared your resume to the job: {len(matched)} matched skills, {len(missing)} gaps")
    return state


# ------------------------------------------------------------------ local
def _local_rewrite(state: State) -> State:
    """No-LLM polish: gently tighten weak openings. Never adds facts."""
    r = state["resume"]
    missing = state.get("missing", [])
    suggestions: list[BulletSuggestion] = []
    for ei, exp in enumerate(r.experience):
        hidden = set(exp.hidden_bullets or [])
        for bi, bullet in enumerate(exp.bullets):
            if bi in hidden or not bullet.strip():
                continue
            low = bullet.lower()
            hits = [k for k in missing if k in low]
            stripped = bullet.strip()
            if not re.search(r"(?i)\b(improved|reduced|increased|built|led|delivered|launched|automated)\b", stripped):
                polished = re.sub(r"^(responsible for|worked on|was in charge of|tasked with)\s+", "", stripped, flags=re.I)
                polished = re.sub(r"^helped with\s+", "Supported ", polished, flags=re.I)
                polished = polished[:1].upper() + polished[1:] if polished else polished
                if polished and polished != stripped:
                    suggestions.append(BulletSuggestion(
                        exp_index=ei, bullet_index=bi, original=bullet,
                        suggested=polished,
                        reason="Local polish: tightened the opening verb (no facts changed)",
                        keywords=hits))
    state["suggestions"] = suggestions[:12]
    state["summary_suggestion"] = None
    state["mode"] = "local-fallback"
    state.setdefault("steps", []).append(
        "No Groq key detected — used the built-in local engine (light polish only). "
        "Add a free Groq key in Settings for full AI rewrites.")
    return state


# ------------------------------------------------------------------- groq
REWRITE_SYSTEM_PROMPT = """You rewrite resume bullets so they fit a job description. Hard rules:
1. Never add a number, percentage, metric, employer, product, tool or job title that is not already in the original bullet.
2. Never claim a skill from the job description unless the original bullet or the candidate's skills list already contains it.
3. Keep the same facts and tense. One line per bullet. No first person.
4. You may use stronger verbs and the job's own vocabulary for work the candidate already did.
5. If no safe improvement exists, return the original text unchanged.
Reply with JSON only: {{"rewrites":[{{"id":"<same id>","text":"<rewritten bullet>"}}]}} with one entry per input bullet."""


def _groq_rewrite(state: State) -> State:
    from langchain_groq import ChatGroq
    from langchain_core.output_parsers import JsonOutputParser
    from langchain_core.prompts import ChatPromptTemplate

    r = state["resume"]
    llm = ChatGroq(model=state.get("model") or DEFAULT_MODEL,
                   api_key=state["api_key"], temperature=0.2, max_tokens=2500)
    bullets_payload = []
    for ei, exp in enumerate(r.experience):
        hidden = set(exp.hidden_bullets or [])
        for bi, b in enumerate(exp.bullets):
            if bi in hidden or not b.strip():
                continue
            bullets_payload.append({"id": f"e{ei}b{bi}", "bullet": b})
    if not bullets_payload:
        state["suggestions"] = []
        state["summary_suggestion"] = None
        state["mode"] = "groq"
        state.setdefault("steps", []).append("No visible bullets to rewrite — unhide a bullet in Content first")
        return state
    prompt = ChatPromptTemplate.from_messages([
        ("system", REWRITE_SYSTEM_PROMPT),
        ("human",
         "JOB DESCRIPTION:\n{jd}\n\nCANDIDATE SKILLS: {skills}\n\nBULLETS TO REWRITE:\n{bullets}"),
    ])
    chain = prompt | llm | JsonOutputParser()
    try:
        out = chain.invoke({
            "jd": state.get("jd", "")[:6000],
            "skills": ", ".join(r.skills),
            "bullets": json.dumps(bullets_payload, indent=1),
        })
    except Exception as exc:  # network/quota — degrade gracefully, never crash
        state.setdefault("warnings", []).append(f"Groq call failed ({type(exc).__name__}); fell back to local polish.")
        return _local_rewrite(state)

    by_id = {rw.get("id"): (rw.get("text") or "").strip()
             for rw in out.get("rewrites", []) if rw.get("id") and rw.get("text")}
    suggestions: list[BulletSuggestion] = []
    for ei, exp in enumerate(r.experience):
        hidden = set(exp.hidden_bullets or [])
        for bi, b in enumerate(exp.bullets):
            if bi in hidden:
                continue
            text = by_id.get(f"e{ei}b{bi}", "")
            if text and text != b.strip():
                missing_hits = [k for k in state.get("missing", []) if k in text.lower()]
                suggestions.append(BulletSuggestion(
                    exp_index=ei, bullet_index=bi, original=b, suggested=text,
                    reason="Rewritten to fit the job description (same facts, stronger verbs)",
                    keywords=missing_hits))
    state["suggestions"] = suggestions
    state["summary_suggestion"] = None
    state["mode"] = "groq"
    state.setdefault("steps", []).append(
        f"Groq ({state.get('model')}) rewrote {len(suggestions)} bullet(s) against the job description")
    return state


def rewrite_bullets(state: State) -> State:
    key = state.get("api_key") or os.getenv("GROQ_API_KEY", "")
    if key:
        state["api_key"] = key
        return _groq_rewrite(state)
    return _local_rewrite(state)


# ----------------------------------------------------------------- safety
def safety_verify(state: State) -> State:
    allowed = {sk.lower() for sk in state["resume"].skills}
    for s in state.get("suggestions", []):
        status, notes = safety.check(s.original, s.suggested, allowed)
        # Rule 5 backstop: if the text still differs only trivially, don't surface noise
        if s.suggested.strip().lower() == s.original.strip().lower():
            status, notes = "ok", []
        s.safety, s.safety_notes = status, notes
    flagged = sum(1 for s in state.get("suggestions", []) if s.safety == "flagged")
    if flagged:
        state.setdefault("warnings", []).append(
            f"{flagged} suggestion(s) flagged by the safety check (new numbers/names) — review before applying.")
    state.setdefault("steps", []).append("Ran the safety check — no invented metrics slip through silently")
    return state


def score(state: State) -> State:
    state.setdefault("steps", []).append("Scored format survivability and job match")
    return state


def build_graph():
    g = StateGraph(State)
    g.add_node("extract_jd", extract_jd)
    g.add_node("gap_analysis", gap_analysis)
    g.add_node("rewrite_bullets", rewrite_bullets)
    g.add_node("safety_verify", safety_verify)
    g.add_node("score", score)
    g.set_entry_point("extract_jd")
    g.add_edge("extract_jd", "gap_analysis")
    g.add_edge("gap_analysis", "rewrite_bullets")
    g.add_edge("rewrite_bullets", "safety_verify")
    g.add_edge("safety_verify", "score")
    g.add_edge("score", END)
    return g.compile()


IMPORT_SYSTEM_PROMPT = """You convert raw resume text into a clean, complete resume in the best ATS-friendly format for SmartCV.
Reply with JSON only, using exactly this shape:
{"name":str,"title":str,"email":str,"phone":str,"location":str,"linkedin":str,"github":str,"website":str,"links":[str],"summary":str,"skills":[str],"experience":[{"role":str,"company":str,"location":str,"start":str,"end":str,"bullets":[str]}],"education":[{"school":str,"degree":str,"field":str,"start":str,"end":str,"notes":str}],"projects":[{"name":str,"link":str,"description":str,"bullets":[str]}],"certifications":[{"name":str,"issuer":str,"date":str,"link":str,"notes":str}],"achievements":[str],"customSections":[{"title":str,"items":[str],"hidden":false}]}

Rules:
1. Copy every fact from the text: name, headline, contact details, links, summary, skills, experience, education, projects, certifications, achievements, and extra sections (for example Languages, Hobbies, Publications, Volunteer) as customSections. Never invent employers, dates, numbers, metrics, links, tools or skills.
2. Experience: one entry per real job or internship. Do not put projects, coursework or education in experience. Merge repeated lines about the same role into one entry. Keep 2-6 concise bullets per role, in the candidate's own words, ideally starting with an action verb.
3. Education: one entry per real degree. Merge school, degree, field, dates and notes that belong to the same degree into one entry. Never duplicate the same education entry.
4. Projects: each project has a name, link if present, description, and concise bullets. Keep projects as projects, never as experience.
5. Skills: clean single skills and tools only. No sentences, no duplicates, no filler. Include the real skills from the Skills section and tools named in bullets. Put the strongest first and keep the list compact (about 12-20 skills).
6. Bullets: copy facts verbatim. No first person. Never add numbers, results or tools the text does not state.
7. Use customSections for additional headings in the text, with a title and one item per line.
8. Return every real section from the text. Missing fields become empty strings or empty lists. No markdown. Reply with the JSON object only."""


def _clean_text(value: object) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def _key(value: object) -> str:
    return re.sub(r"[^a-z0-9+#]+", " ", _clean_text(value).lower()).strip()


def _dedupe_strings(items: list, limit: int | None = None) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for item in items or []:
        text = re.sub(r"^[\s•●▪◦*\-–—]+|\s+$", "", _clean_text(item)).strip(" .,;|")
        if not text:
            continue
        key = text.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(text)
    return out[:limit] if limit else out


def _clean_import_resume(r: Resume) -> Resume:
    """Tidy AI/parser import results: dedupe entries, clean skills, drop empties."""
    # Skills: split any grouped values, dedupe, drop sentences, keep compact.
    raw_skills: list[str] = []
    for skill in r.skills or []:
        for part in re.split(r"[,;|]", _clean_text(skill)):
            raw_skills.append(part)
    skills: list[str] = []
    seen_skills: set[str] = set()
    for item in raw_skills:
        item = item.strip(" .-–—•")
        if not item or len(item) > 40 or len(item.split()) > 5:
            continue
        key = item.lower()
        if key in seen_skills:
            continue
        seen_skills.add(key)
        skills.append(item)
    skills = skills[:20]

    # Experience: merge duplicates of the same role, dedupe bullets.
    experience: list[Experience] = []
    for e in r.experience or []:
        if not isinstance(e, Experience):
            continue
        role = _clean_text(e.role)[:120]
        company = _clean_text(e.company)[:120]
        location = _clean_text(e.location)[:80]
        start = _clean_text(e.start)[:40]
        end = _clean_text(e.end)[:40]
        bullets = _dedupe_strings(e.bullets, 8)
        if not (role or company or bullets):
            continue
        match: Experience | None = None
        for x in experience:
            same_role = bool(_key(role)) and _key(role) == _key(x.role)
            same_company = bool(_key(company)) and _key(company) == _key(x.company)
            same_dates = bool(_key(start) or _key(end)) and _key(start) == _key(x.start) and _key(end) == _key(x.end)
            if (same_role and same_company) or ((same_role or same_company) and same_dates):
                match = x
                break
        if match is not None:
            match.role = match.role or role
            match.company = match.company or company
            match.location = match.location or location
            match.start = match.start or start
            match.end = match.end or end
            match.bullets = _dedupe_strings([*match.bullets, *bullets], 8)
        else:
            experience.append(Experience(
                id="", role=role, company=company, location=location,
                start=start, end=end, bullets=bullets, hidden_bullets=[],
            ))
    experience = experience[:8]

    # Education: merge duplicate degrees/schools.
    education: list[Education] = []
    for e in r.education or []:
        if not isinstance(e, Education):
            continue
        school = _clean_text(e.school)[:120]
        degree = _clean_text(e.degree)[:80]
        field = _clean_text(e.field)[:80]
        start = _clean_text(e.start)[:40]
        end = _clean_text(e.end)[:40]
        notes = _clean_text(e.notes)[:200]
        if not (school or degree or field):
            continue
        match = None
        for x in education:
            same_school = bool(_key(school)) and _key(school) == _key(x.school)
            same_degree = bool(_key(degree)) and _key(degree) == _key(x.degree)
            same_field = bool(_key(field)) and _key(field) == _key(x.field)
            same_dates = bool(_key(start) or _key(end)) and _key(start) == _key(x.start) and _key(end) == _key(x.end)
            if same_school and (same_degree or same_field or not degree or not x.degree):
                match = x
                break
            if same_degree and same_field and (same_school or not school or not x.school):
                match = x
                break
            if same_dates and same_school:
                match = x
                break
        if match is not None:
            match.school = match.school or school
            match.degree = match.degree or degree
            match.field = match.field or field
            match.start = match.start or start
            match.end = match.end or end
            if notes and _key(notes) not in _key(match.notes):
                match.notes = _clean_text(f"{match.notes} {notes}")[:200]
        else:
            education.append(Education(
                id="", school=school, degree=degree, field=field,
                start=start, end=end, notes=notes,
            ))
    education = education[:4]

    # Projects: merge duplicates by name.
    projects: list[Project] = []
    for p in r.projects or []:
        if not isinstance(p, Project):
            continue
        name = _clean_text(p.name)[:120]
        link = _clean_text(p.link)[:200]
        description = _clean_text(p.description)[:600]
        bullets = _dedupe_strings(p.bullets, 8)
        if not (name or bullets or description):
            continue
        match = next((x for x in projects if bool(_key(name)) and _key(x.name) == _key(name)), None)
        if match is not None:
            match.link = match.link or link
            match.description = match.description or description
            match.bullets = _dedupe_strings([*match.bullets, *bullets], 8)
        else:
            projects.append(Project(
                id="", name=name, link=link, description=description,
                bullets=bullets, hidden_bullets=[],
            ))
    projects = projects[:8]

    # Certifications: dedupe by name.
    certifications: list[Certification] = []
    seen_certs: set[str] = set()
    for c in r.certifications or []:
        if not isinstance(c, Certification):
            continue
        name = _clean_text(c.name)[:120]
        if not name:
            continue
        key = _key(name)
        if key in seen_certs:
            continue
        seen_certs.add(key)
        certifications.append(Certification(
            id="", name=name, issuer=_clean_text(c.issuer)[:120],
            date=_clean_text(c.date)[:40], link=_clean_text(c.link)[:200],
            notes=_clean_text(c.notes)[:200],
        ))
    certifications = certifications[:12]

    # Achievements + custom sections: dedupe and merge by title.
    achievements = _dedupe_strings(r.achievements, 20)
    custom_sections: list[CustomSection] = []
    for s in r.customSections or []:
        if not isinstance(s, CustomSection):
            continue
        title = _clean_text(s.title)[:80]
        items = _dedupe_strings(s.items, 20)
        if not title and not items:
            continue
        match = next((x for x in custom_sections if bool(_key(title)) and _key(x.title) == _key(title)), None)
        if match is not None:
            match.items = _dedupe_strings([*match.items, *items], 20)
        else:
            custom_sections.append(CustomSection(
                id="", title=title or "Additional", items=items, hidden=bool(s.hidden),
            ))
    custom_sections = custom_sections[:8]

    return r.model_copy(update={
        "name": _clean_text(r.name)[:80],
        "title": _clean_text(r.title)[:100],
        "email": _clean_text(r.email)[:120],
        "phone": _clean_text(r.phone)[:60],
        "location": _clean_text(r.location)[:80],
        "linkedin": _clean_text(r.linkedin)[:200],
        "github": _clean_text(r.github)[:200],
        "website": _clean_text(r.website)[:200],
        "links": _dedupe_strings(r.links, 10),
        "summary": _clean_text(r.summary)[:1200],
        "skills": skills,
        "experience": experience,
        "education": education,
        "projects": projects,
        "certifications": certifications,
        "achievements": achievements,
        "customSections": custom_sections,
    })


def structure_resume(text: str, model: str, api_key: str | None) -> ImportResult:
    """Parse raw resume text (pasted or PDF-extracted) into structured fields.

    With a Groq key the model fits the full resume into a clean format. Without
    one, or on any failure, the deterministic parser runs. Either way the user
    reviews every field.
    """
    key = api_key or os.getenv("GROQ_API_KEY", "")
    if not key:
        return ImportResult(
            resume=_clean_import_resume(parse_resume_text(text)),
            mode="local-fallback",
            warnings=["No Groq key — used the built-in parser. Review every field before tailoring."],
        )
    try:
        from langchain_groq import ChatGroq
        from langchain_core.messages import HumanMessage, SystemMessage
        from langchain_core.output_parsers import JsonOutputParser

        def llm_for(level: int):
            return ChatGroq(
                model=model or DEFAULT_MODEL, api_key=key, temperature=0.0,
                max_tokens=3500 if level == 0 else 2000,
            )

        def messages_for(level: int):
            limit = 14000 if level == 0 else 7000
            return [
                SystemMessage(content=IMPORT_SYSTEM_PROMPT),
                HumanMessage(content="RESUME TEXT:\n" + clip(text, limit)),
            ]

        out = JsonOutputParser().parse(invoke_with_retry(llm_for, messages_for).content)
        if not isinstance(out, dict):
            raise ValueError("import JSON was not an object")
        for field in ("experience", "education", "skills", "projects", "certifications", "achievements", "customSections"):
            if not isinstance(out.get(field), list):
                out[field] = []
        resume = _clean_import_resume(Resume(**out))
        return ImportResult(resume=resume, mode="groq")
    except Exception as exc:
        return ImportResult(
            resume=_clean_import_resume(parse_resume_text(text)),
            mode="local-fallback",
            warnings=[f"Groq call failed ({type(exc).__name__}); used the built-in parser. Review every field."],
        )


def run_agent(resume: Resume, jd: str, model: str, api_key: str | None) -> dict:
    graph = build_graph()
    final = graph.invoke({
        "resume": resume, "jd": jd, "model": model,
        "api_key": api_key or "", "steps": [], "warnings": [], "suggestions": [],
    })
    f_score, f_break = ats.format_score(resume)
    m_score = matched = missing = m_break = None
    profile = {"title": "", "seniority": "", "years": None,
               "required": [], "preferred": [], "skills": []}
    if jd.strip():
        m_score, matched, missing, m_break = ats.match_score(resume, jd)
        profile = ats.extract_jd_profile(jd)
    return {
        "suggestions": final.get("suggestions", []),
        "summary_suggestion": final.get("summary_suggestion"),
        "matched_keywords": final.get("matched") or (matched or []),
        "missing_keywords": final.get("missing") or (missing or []),
        "jd_title": final.get("jd_title") or profile["title"],
        "jd_skills": final.get("jd_skills") or profile["skills"],
        "jd_required_skills": profile["required"],
        "jd_preferred_skills": profile["preferred"],
        "jd_seniority": profile["seniority"],
        "jd_years": profile["years"],
        "format_score": f_score,
        "match_score": m_score,
        "format_breakdown": f_break,
        "match_breakdown": m_break or [],
        "agent_mode": final.get("mode", "local-fallback"),
        "steps": final.get("steps", []),
        "warnings": final.get("warnings", []),
    }
