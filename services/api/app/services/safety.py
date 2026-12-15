"""Safety nets: the agent must never invent metrics, employers, or skills.

Deterministic, pure-Python checks (no LLM) run on every AI-suggested bullet.
A suggestion that introduces a number, percentage, or company/skill that was
not in the user's original text is flagged so the UI can warn before apply.
"""
from __future__ import annotations
import re

_NUM_RE = re.compile(r"\d+(?:\.\d+)?\s*(?:%|percent|x\b|k\b|m\b)?", re.I)
_CAP_RE = re.compile(r"\b[A-Z][a-zA-Z0-9&.'-]{2,}(?:\s+[A-Z][a-zA-Z0-9&.'-]{2,})*\b")
_STOP = {
    "Led", "Built", "Improved", "Increased", "Reduced", "Managed", "Developed",
    "Designed", "Created", "Implemented", "Delivered", "Launched", "The", "And",
    "For", "With", "Using", "JavaScript", "TypeScript", "Python", "React",
}


def _numbers(text: str) -> set[str]:
    return {m.group(0).strip().lower() for m in _NUM_RE.finditer(text or "")}


def _proper_nouns(text: str) -> set[str]:
    out = set()
    for m in _CAP_RE.finditer(text or ""):
        phrase = m.group(0).strip()
        if phrase not in _STOP and len(phrase) > 2:
            out.add(phrase.lower())
    return out


KNOWN_TOOLS = {
    "kubernetes", "aws", "azure", "gcp", "react", "angular", "vue", "node.js",
    "tensorflow", "pytorch", "spark", "kafka", "docker", "terraform", "jenkins",
    "gitlab", "github actions", "postgresql", "mysql", "mongodb", "redis",
    "elasticsearch", "snowflake", "tableau", "power bi", "salesforce", "sap",
    "figma", "sketch", "jira", "confluence", "slack", "excel", "powerpoint",
    "word", "photoshop", "illustrator", "wordpress", "shopify", "stripe",
    "fastapi", "django", "flask", "spring", "laravel", "rails", "express",
    "langchain", "langgraph", "openai", "groq", "hugging face",
}
TITLES = {
    "manager", "director", "senior", "lead", "principal", "architect",
    "consultant", "engineer", "developer", "analyst", "designer", "administrator",
    "specialist", "supervisor", "coordinator", "executive", "chief",
}


def check(original: str, suggested: str, allowed_extra: set[str] | None = None) -> tuple[str, list[str]]:
    """Return (status, notes). Enforces rewrite rules 1-2 deterministically.

    already_allowed: lowercased tokens the candidate already claims (their
    skills list) — a rewrite may reuse those, but nothing brand new.
    """
    notes: list[str] = []
    allowed = {a.lower() for a in (allowed_extra or set())}
    low_s, low_o = suggested.lower(), original.lower()

    # Rule 1/2: new tools or products named in the rewrite
    new_tools = sorted(t for t in KNOWN_TOOLS if t in low_s and t not in low_o and t not in allowed)
    if new_tools:
        notes.append("Names new tool(s) not in your original or skills list: " + ", ".join(new_tools) + ". Verify before applying.")
    # Rule 1: new job titles smuggled in
    new_titles = sorted(t for t in TITLES if re.search(rf"\b{t}\b", low_s) and not re.search(rf"\b{t}\b", low_o))
    if new_titles:
        notes.append("Introduces new title word(s): " + ", ".join(new_titles) + ". Verify before applying.")
    # Rule 3: first person
    if re.search(r"\b(i|my|me|we|our|us)\b", low_s):
        notes.append("Contains first-person wording — rewrites must stay impersonal.")
    new_nums = _numbers(suggested) - _numbers(original)
    # Ignore bare small numbers that commonly appear as part of tool names etc.
    new_nums = {n for n in new_nums if any(ch.isdigit() for ch in n)}
    if new_nums:
        notes.append(
            "Introduces new number(s) not in your original: "
            + ", ".join(sorted(new_nums)[:6])
            + ". Verify before applying."
        )
    new_names = _proper_nouns(suggested) - _proper_nouns(original)
    # Only flag clearly new multi-word proper names mid-sentence (likely invented
    # entities). Sentence-initial capitalisation is ignored — every rewrite
    # starts with a capitalised verb.
    multi = {n for n in new_names if " " in n and not low_s.startswith(n)}
    if multi:
        notes.append(
            "Introduces new name(s) not in your original: "
            + ", ".join(sorted(multi)[:4])
            + ". Verify before applying."
        )
    if len(suggested.strip()) > max(320, len(original.strip()) * 2 + 60):
        notes.append("Much longer than the original bullet — check it still reads like your own work.")
    return ("flagged" if notes else "ok", notes)
