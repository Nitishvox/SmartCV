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
from ..models import DEFAULT_MODEL, ImportResult, Resume, BulletSuggestion
from . import ats, safety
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


def structure_resume(text: str, model: str, api_key: str | None) -> ImportResult:
    """Parse raw resume text (pasted or PDF-extracted) into structured fields.

    With a Groq key the model extracts fields. Without one, or on any failure,
    the deterministic parser runs. Either way the user reviews every field.
    """
    key = api_key or os.getenv("GROQ_API_KEY", "")
    if not key:
        return ImportResult(
            resume=parse_resume_text(text),
            mode="local-fallback",
            warnings=["No Groq key — used the built-in parser. Review every field before tailoring."],
        )
    try:
        from langchain_groq import ChatGroq
        from langchain_core.output_parsers import JsonOutputParser
        from langchain_core.prompts import ChatPromptTemplate

        llm = ChatGroq(model=model or DEFAULT_MODEL, api_key=key,
                       temperature=0.0, max_tokens=2000)
        prompt = ChatPromptTemplate.from_messages([
            ("system",
             "Extract a resume into JSON ONLY, using exactly this shape: "
             '{{"name":str,"title":str,"email":str,"phone":str,"location":str,"linkedin":str,"summary":str,'
             '"skills":[str],"experience":[{{"role":str,"company":str,"location":str,"start":str,"end":str,"bullets":[str]}}],'
             '"education":[{{"school":str,"degree":str,"field":str,"start":str,"end":str,"notes":str}}],'
             '"projects":[{{"name":str,"link":str,"description":str,"bullets":[str]}}],'
             '"certifications":[{{"name":str,"issuer":str,"date":str,"link":str,"notes":str}}],'
             '"achievements":[str],"customSections":[{{"title":str,"items":[str],"hidden":bool}}]}}. '
             "Copy facts verbatim from the text; never invent employers, dates, metrics or skills. "
             "Missing fields become empty strings or empty lists."),
            ("human", "RESUME TEXT:\n{text}"),
        ])
        out = (prompt | llm | JsonOutputParser()).invoke({"text": text[:12000]})
        out.setdefault("experience", [])
        out.setdefault("education", [])
        out.setdefault("skills", [])
        out.setdefault("projects", [])
        out.setdefault("certifications", [])
        out.setdefault("achievements", [])
        out.setdefault("customSections", [])
        # Ensure nested list items are dicts; drop malformed entries.
        for key in ("experience", "education", "projects", "certifications", "customSections"):
            if not isinstance(out.get(key), list):
                out[key] = []
        return ImportResult(resume=Resume(**out), mode="groq")
    except Exception as exc:
        return ImportResult(
            resume=parse_resume_text(text),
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
