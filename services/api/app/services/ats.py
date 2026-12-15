"""Deterministic ATS scoring — plain code, never an LLM guess.

Two honestly-scoped scores:
  * format_score — does this resume survive machine extraction? (no JD needed)
  * match_score  — keyword + requirement overlap against ONE job description.

Every check carries its own weight, so the UI can show the math behind the
number instead of hiding it.
"""
from __future__ import annotations
import re
from ..models import Experience, Resume, ScoreBreakdown

_WORD = re.compile(r"[a-z0-9][a-z0-9+#./-]{1,30}", re.I)

# Skill-ish vocabulary used to extract requirements from a JD without an LLM.
SKILL_LEXICON = [
    "python", "javascript", "typescript", "react", "next.js", "node.js", "sql",
    "postgresql", "mysql", "mongodb", "redis", "docker", "kubernetes", "aws",
    "gcp", "azure", "fastapi", "django", "flask", "langchain", "langgraph",
    "llm", "machine learning", "data analysis", "pandas", "numpy", "scikit-learn",
    "rest api", "rest apis", "graphql", "git", "ci/cd", "agile", "scrum", "testing",
    "pytest", "tailwind", "figma", "project management", "excel", "tableau",
    "power bi", "seo", "marketing", "salesforce", "crm", "customer support",
    "communication", "leadership", "problem solving", "html", "css", "java",
    "c++", "rust", "go", "terraform", "linux", "api design", "unit testing",
    "code review", "microservices", "system design", "data engineering",
    "spark", "kafka", "airflow", "snowflake", "dbt", "celery",
]


def tokenize(text: str) -> set[str]:
    return {t.lower() for t in _WORD.findall(text or "")}


def visible_bullets(exp: Experience) -> list[str]:
    """Bullets shown on the current tailored version (hidden ones are skipped)."""
    hidden = set(exp.hidden_bullets or [])
    return [b for i, b in enumerate(exp.bullets) if i not in hidden and b.strip()]


def extract_jd_skills(jd: str) -> tuple[str, list[str]]:
    low = (jd or "").lower()
    title = ""
    m = re.search(r"(?im)^\s*(?:job title|title|position)\s*[:\-]\s*(.+)$", jd or "")
    if m:
        title = m.group(1).strip()[:80]
    if not title:
        for line in (jd or "").splitlines()[:6]:
            line = line.strip()
            if 3 < len(line) <= 70 and not line.endswith(":"):
                title = line
                break
    found = [s for s in SKILL_LEXICON if s in low]
    return title, found


def resume_text(r: Resume) -> str:
    """Plain text of the visible resume content — the basis of all scoring."""
    parts = [r.name, r.title, r.summary, " ".join(r.skills)]
    for e in r.experience:
        parts += [e.role, e.company, e.location, " ".join(visible_bullets(e))]
    for e in r.education:
        parts += [e.school, e.degree, e.field, e.notes]
    return "\n".join(p for p in parts if p)


def format_score(r: Resume) -> tuple[int, list[ScoreBreakdown]]:
    """Parsing survivability — no job description required."""
    checks: list[ScoreBreakdown] = []

    def add(label: str, ratio: float, weight: int, detail: str) -> None:
        ratio = max(0.0, min(1.0, ratio))
        checks.append(ScoreBreakdown(label=label, score=round(ratio * 100), max=100, weight=weight, detail=detail))

    contact_hits = [v for v in (r.email, r.phone) if v.strip()]
    add("Contact details", len(contact_hits) / 2, 20,
        "Email and phone present" if len(contact_hits) == 2
        else f"{len(contact_hits)} of 2 — add {'an email' if not r.email.strip() else 'a phone number'}")

    sections = {
        "Summary": bool(r.summary.strip()),
        "Skills": bool(r.skills),
        "Experience": bool(r.experience),
        "Education": bool(r.education),
    }
    missing_sections = [k for k, ok in sections.items() if not ok]
    add("Standard section headings", sum(sections.values()) / 4, 20,
        "Summary, Skills, Experience, Education present" if not missing_sections
        else "Missing: " + ", ".join(missing_sections))

    dated = sum(1 for e in r.experience if (e.start.strip() or e.end.strip()))
    add("Parseable dates", dated / len(r.experience) if r.experience else 0, 20,
        f"{dated} of {len(r.experience)} roles have dates" if r.experience
        else "Add at least one role with dates")

    words = len(resume_text(r).split())
    add("Content depth", min(words, 250) / 250, 20,
        f"{words} words — aim for 250–650" if words < 250 else f"{words} words")

    skill_count = len([s for s in r.skills if s.strip()])
    add("Plain-text skills", min(skill_count, 5) / 5, 20,
        f"{skill_count} skills listed" if skill_count >= 5
        else f"{skill_count} skills — list 8–15 as plain text")

    total = round(sum(c.score * c.weight for c in checks) / max(sum(c.weight for c in checks), 1))
    return total, checks


def match_score(r: Resume, jd: str) -> tuple[int, list[str], list[str], list[ScoreBreakdown]]:
    """Keyword + requirement overlap against one specific JD.

    Returns (score, matched, missing, breakdown). Weighted: keyword coverage
    40%, skills coverage 20%, title alignment 15%, section completeness 15%,
    date consistency 10%.
    """
    title, skills = extract_jd_skills(jd)
    if not skills:
        # Fallback: frequent JD words that are not stopwords.
        stop = {"the", "and", "you", "will", "with", "for", "our", "team", "role",
                "job", "required", "years", "experience", "work", "ability", "strong",
                "this", "that", "have", "from", "your", "are", "who", "what"}
        freq: dict[str, int] = {}
        for t in tokenize(jd):
            if len(t) > 3 and t not in stop:
                freq[t] = freq.get(t, 0) + 1
        skills = [w for w, _ in sorted(freq.items(), key=lambda kv: (-kv[1], kv[0]))[:12]]

    have = tokenize(resume_text(r))
    user_skills = {s.lower().strip() for s in r.skills if s.strip()}
    matched, missing = [], []
    for s in skills:
        if s in user_skills or s in have or all(p in have for p in s.split()):
            matched.append(s)
        else:
            missing.append(s)

    breakdown: list[ScoreBreakdown] = []

    def add(label: str, ratio: float, weight: int, detail: str) -> None:
        ratio = max(0.0, min(1.0, ratio))
        breakdown.append(ScoreBreakdown(label=label, score=round(ratio * 100), max=100, weight=weight, detail=detail))

    add("Keyword coverage", len(matched) / max(len(skills), 1), 40,
        f"{len(matched)} of {len(skills)} job keywords found on your resume")

    in_list = sum(1 for s in skills if s in user_skills)
    add("Skills coverage", in_list / max(len(skills), 1), 20,
        f"{in_list} of {len(skills)} job skills appear in your Skills list")

    title_hit = bool(title) and any(p in have for p in title.lower().split() if len(p) > 2)
    add("Title alignment", 1.0 if title_hit else 0.0, 15,
        f"Matches job title: “{title}”" if title_hit
        else (f"Job title “{title}” not found in your resume" if title else "No job title detected in the posting"))

    section_hits = sum(bool(v) for v in (r.summary.strip(), r.skills, r.experience, r.education))
    add("Section completeness", section_hits / 4, 15, f"{section_hits} of 4 core sections present")

    dated = sum(1 for e in r.experience if e.start.strip() and e.end.strip())
    add("Date consistency", dated / len(r.experience) if r.experience else 0, 10,
        f"{dated} of {len(r.experience)} roles have start and end dates")

    total = round(sum(b.score * b.weight for b in breakdown) / 100)
    return total, matched, missing, breakdown
