"""Deterministic resume text parser for the no-LLM import path.

It copies facts from the text and never invents employers, dates, metrics or
skills. The result is a best-effort structure the user reviews in the builder.
"""
from __future__ import annotations
import re

from ..models import Certification, CustomSection, Education, Experience, Project, Resume
from . import ats

EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
PHONE_RE = re.compile(r"(?:\+?\d[\d\s().-]{7,}\d)")
LINKEDIN_RE = re.compile(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[\w\-%.]+", re.I)
GITHUB_RE = re.compile(r"(?:https?://)?(?:www\.)?github\.com/[A-Za-z0-9_.-]+", re.I)
URL_RE = re.compile(r"https?://[^\s,)]+", re.I)
LOCATION_RE = re.compile(r"\b([A-Z][A-Za-z .'-]+,\s*(?:[A-Z]{2}|[A-Z][A-Za-z .'-]+))\b")
DATE_RANGE_RE = re.compile(
    r"(?i)((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{1,2}/\d{4}|\d{4})"
    r"\s*(?:[-–—]|to)\s*"
    r"((?:present|current|now)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{1,2}/\d{4}|\d{4})"
)
BULLET_RE = re.compile(r"^\s*(?:[•●▪◦*\-–—]|\d+[.)])\s+")
DEGREE_RE = re.compile(
    r"(?i)\b(?:b\.?s\.?|b\.?sc\.?|b\.?a\.?|b\.?f\.?a\.?|b\.?b\.?a\.?|b\.?tech\.?|b\.?e\.?|m\.?s\.?|m\.?sc\.?|m\.?a\.?|m\.?f\.?a\.?|m\.?b\.?a\.?|m\.?tech\.?|ph\.?d\.?|doctor|bachelor|master|associate|diploma|certificate|llb|llm|md|dds|rn|bsn|msn)\b"
)
SCHOOL_RE = re.compile(r"(?i)\b(university|college|institute|school|academy|polytechnic)\b")

HEADINGS = {
    "summary": "summary",
    "profile": "summary",
    "professional summary": "summary",
    "objective": "summary",
    "about": "summary",
    "about me": "summary",
    "experience": "experience",
    "work experience": "experience",
    "professional experience": "experience",
    "employment": "experience",
    "employment history": "experience",
    "work history": "experience",
    "education": "education",
    "academic background": "education",
    "academics": "education",
    "skills": "skills",
    "technical skills": "skills",
    "core competencies": "skills",
    "core skills": "skills",
    "technologies": "skills",
    "tools": "skills",
    "projects": "projects",
    "project": "projects",
    "certifications": "certifications",
    "certification": "certifications",
    "certificates": "certifications",
    "certificate": "certifications",
    "achievements": "achievements",
    "achievement": "achievements",
    "awards": "achievements",
    "award": "achievements",
    "honors": "achievements",
    "honor": "achievements",
    "accomplishments": "achievements",
    "accomplishment": "achievements",
    "publications": "other",
    "languages": "other",
    "volunteer": "other",
    "volunteer experience": "other",
    "interests": "other",
    "hobbies": "other",
}

ROLE_WORDS = {
    "engineer", "developer", "designer", "manager", "analyst", "scientist",
    "consultant", "architect", "specialist", "lead", "director", "coordinator",
    "administrator", "accountant", "nurse", "teacher", "marketer", "writer",
    "researcher", "officer", "assistant", "technician", "strategist", "founder",
    "intern", "recruiter", "editor", "producer", "supervisor",
}

SKILL_DISPLAY = {
    "python": "Python", "javascript": "JavaScript", "typescript": "TypeScript",
    "react": "React", "next.js": "Next.js", "node.js": "Node.js", "sql": "SQL",
    "postgresql": "PostgreSQL", "mysql": "MySQL", "mongodb": "MongoDB",
    "redis": "Redis", "docker": "Docker", "kubernetes": "Kubernetes",
    "aws": "AWS", "gcp": "GCP", "azure": "Azure", "fastapi": "FastAPI",
    "django": "Django", "flask": "Flask", "langchain": "LangChain",
    "langgraph": "LangGraph", "llm": "LLM", "machine learning": "Machine Learning",
    "data analysis": "Data Analysis", "pandas": "pandas", "numpy": "NumPy",
    "scikit-learn": "scikit-learn", "rest api": "REST API", "rest apis": "REST APIs",
    "graphql": "GraphQL", "git": "Git", "ci/cd": "CI/CD", "agile": "Agile",
    "scrum": "Scrum", "testing": "Testing", "pytest": "pytest", "tailwind": "Tailwind CSS",
    "figma": "Figma", "project management": "Project Management", "excel": "Excel",
    "tableau": "Tableau", "power bi": "Power BI", "seo": "SEO", "marketing": "Marketing",
    "salesforce": "Salesforce", "crm": "CRM", "customer support": "Customer Support",
    "communication": "Communication", "leadership": "Leadership",
    "problem solving": "Problem Solving", "html": "HTML", "css": "CSS",
    "java": "Java", "c++": "C++", "rust": "Rust", "go": "Go",
    "terraform": "Terraform", "linux": "Linux", "api design": "API Design",
    "unit testing": "Unit Testing", "code review": "Code Review",
    "microservices": "Microservices", "system design": "System Design",
    "data engineering": "Data Engineering", "spark": "Spark", "kafka": "Kafka",
    "airflow": "Airflow", "snowflake": "Snowflake", "dbt": "dbt", "celery": "Celery",
}


def _clean_lines(text: str) -> list[str]:
    return [ln.strip() for ln in (text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")]


def _heading_key(line: str) -> str | None:
    raw = line.strip().strip(":").strip()
    if not raw or len(raw) > 40 or len(raw.split()) > 4:
        return None
    key = re.sub(r"[^a-z ]", "", raw.lower()).strip()
    key = re.sub(r"\s+", " ", key)
    if key in HEADINGS:
        return HEADINGS[key]
    # Fuzzy fallback for combined headings like "Certifications and Activities".
    if "project" in key:
        return "projects"
    if "certif" in key:
        return "certifications"
    if "achiev" in key or "award" in key or "honor" in key or "accomplish" in key:
        return "achievements"
    if ("publication" in key or "language" in key or "volunteer" in key
            or "interest" in key or "hobby" in key or "activity" in key or "activities" in key):
        return "other"
    return None


def _split_sections(lines: list[str]) -> tuple[list[str], dict[str, list[str]], dict[str, list[str]]]:
    preamble: list[str] = []
    sections: dict[str, list[str]] = {}
    other_sections: dict[str, list[str]] = {}
    current: str | None = None
    current_other: str | None = None
    for line in lines:
        if not line:
            if current:
                sections[current].append("")
            elif current_other is not None:
                other_sections[current_other].append("")
            else:
                preamble.append("")
            continue
        heading = _heading_key(line)
        if heading:
            if heading == "other":
                current = None
                key = re.sub(r"[^a-z ]", "", line.lower()).strip()
                key = re.sub(r"\s+", " ", key).strip() or "other"
                current_other = key
                other_sections.setdefault(current_other, [])
            else:
                current = heading
                current_other = None
                sections.setdefault(current, [])
            continue
        if current:
            sections[current].append(line)
        elif current_other is not None:
            other_sections[current_other].append(line)
        else:
            preamble.append(line)
    return preamble, sections, other_sections


def _is_contact_line(line: str) -> bool:
    low = line.lower()
    return bool(EMAIL_RE.search(line) or PHONE_RE.search(line) or "linkedin.com" in low or "http" in low)


def _looks_like_name(line: str) -> bool:
    if not line or len(line) > 60 or any(ch.isdigit() for ch in line):
        return False
    if "@" in line or "http" in line.lower() or "|" in line:
        return False
    words = line.split()
    if not (2 <= len(words) <= 5):
        return False
    if not all(re.fullmatch(r"[A-Za-z][A-Za-z.'-]*", w) for w in words):
        return False
    return _heading_key(line) is None


def _looks_like_title(line: str) -> bool:
    if not line or len(line) > 100 or any(ch.isdigit() for ch in line):
        return False
    if "@" in line or "http" in line.lower():
        return False
    if len(line.split()) > 10:
        return False
    low = line.lower()
    return any(word in low for word in ROLE_WORDS)


def _looks_like_location(line: str) -> bool:
    if line.strip().lower() == "remote":
        return True
    return bool(re.fullmatch(r"[A-Z][A-Za-z .'-]+,\s*(?:[A-Z]{2}|[A-Z][A-Za-z .'-]+)", line.strip()))


def _contact(text: str) -> tuple[str, str, str]:
    email = EMAIL_RE.search(text)
    phone = PHONE_RE.search(text)
    linkedin = LINKEDIN_RE.search(text)
    return (
        email.group(0) if email else "",
        phone.group(0).strip() if phone else "",
        linkedin.group(0) if linkedin else "",
    )


def _location(text: str) -> str:
    for line in text.splitlines():
        line = line.strip()
        if not line or "@" in line or "http" in line.lower():
            continue
        if line.lower() == "remote":
            return "Remote"
        m = LOCATION_RE.search(line)
        if m:
            return m.group(1).strip()
    return ""


def _name_title(preamble: list[str], full_text: str) -> tuple[str, str]:
    lines = [l.strip() for l in preamble if l.strip()]
    name = ""
    title = ""
    for line in lines:
        if _is_contact_line(line):
            continue
        if not name and _looks_like_name(line):
            name = line[:80]
            continue
        if name and not title and _looks_like_title(line):
            title = line[:100]
            break
    if not name:
        for line in full_text.splitlines():
            line = line.strip()
            if _looks_like_name(line):
                name = line[:80]
                break
    return name, title


def _summary(lines: list[str], preamble: list[str]) -> str:
    text = " ".join(BULLET_RE.sub("", l.strip()) for l in lines if l.strip())
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        for line in preamble:
            if len(line) > 40 and not _is_contact_line(line) and not _looks_like_name(line):
                text = line
                break
    return text[:1200]


def _skills(section_lines: list[str], full_text: str) -> list[str]:
    raw: list[str] = []
    for line in section_lines:
        line = BULLET_RE.sub("", line.strip())
        if not line:
            continue
        line = re.sub(r"^[A-Za-z /&+-]{2,30}:\s*", "", line)
        raw.extend(re.split(r"\s*[,;|•]\s*|\s{2,}", line))
    low = full_text.lower()
    for skill in ats.SKILL_LEXICON:
        if skill in low:
            raw.append(skill)

    out: list[str] = []
    seen: set[str] = set()
    for item in raw:
        item = item.strip(" .-–—•")
        if not item or len(item) > 40 or len(item.split()) > 4:
            continue
        key = item.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(SKILL_DISPLAY.get(key, item))
    return out[:20]


def _split_role_company(text: str) -> tuple[str, str]:
    text = re.sub(r"\s+", " ", text).strip(" -–—|,")
    if not text:
        return "", ""
    parts = re.split(r"\s+(?:at|@|\||—|–|-)\s+", text, maxsplit=1)
    if len(parts) == 2:
        return parts[0].strip(), parts[1].strip()
    if "," in text:
        a, b = [p.strip() for p in text.split(",", 1)]
        if a and b and len(a.split()) <= 6 and len(b.split()) <= 6:
            return a, b
    return text, ""


def _role_company_from_header(pending: list[str], date_text: str) -> tuple[str, str]:
    parts = [p.strip() for p in pending if p.strip()]
    if date_text.strip():
        parts.append(date_text.strip())
    if not parts:
        return "", ""
    if len(parts) >= 2:
        role = parts[0]
        company = " ".join(parts[1:])
        split_role, split_company = _split_role_company(role)
        if split_company:
            return split_role, split_company
        return role, company
    return _split_role_company(parts[0])


def _experience(section_lines: list[str], full_text: str) -> list[Experience]:
    lines = [l.strip() for l in section_lines if l.strip()]
    if not any(DATE_RANGE_RE.search(l) for l in lines):
        lines = [
            l.strip()
            for l in full_text.splitlines()
            if DATE_RANGE_RE.search(l)
            and (any(w in l.lower() for w in ROLE_WORDS) or "—" in l or "|" in l)
        ]

    entries: list[Experience] = []
    pending: list[str] = []
    current: Experience | None = None

    for line in lines:
        if not line:
            continue
        m = DATE_RANGE_RE.search(line)
        if m:
            date_text = (line[:m.start()] + " " + line[m.end():]).strip(" -–—|,")
            role, company = _role_company_from_header(pending, date_text)
            current = Experience(
                id="",
                role=role[:120],
                company=company[:120],
                location="",
                start=m.group(1).strip(),
                end=m.group(2).strip(),
                bullets=[],
                hidden_bullets=[],
            )
            entries.append(current)
            pending = []
            continue

        if current is None:
            if not BULLET_RE.match(line) and len(line.split()) <= 10:
                pending.append(line)
            continue

        if _looks_like_location(line):
            if not current.location:
                current.location = line[:80]
            continue

        is_bullet = bool(BULLET_RE.match(line))
        bullet = BULLET_RE.sub("", line).strip()
        if not bullet:
            continue
        if is_bullet:
            current.bullets.append(bullet)
        elif current.bullets and (len(bullet.split()) > 6 or bullet.endswith((".", "!", "?"))):
            current.bullets[-1] = (current.bullets[-1] + " " + bullet).strip()
        elif len(bullet.split()) <= 10:
            pending.append(bullet)
        else:
            current.bullets.append(bullet)

    cleaned: list[Experience] = []
    for entry in entries:
        if not (entry.role or entry.company or entry.bullets):
            continue
        entry.bullets = [b for b in entry.bullets if b][:8]
        cleaned.append(entry)
    return cleaned[:8]


def _split_degree(line: str) -> tuple[str, str]:
    line = re.sub(r"\s+", " ", line).strip(" ,-–—")
    m = re.search(r"(?i)\b(?:in|of)\s+(.+)$", line)
    if m:
        return line[:m.start()].strip(" ,-–—"), m.group(1).strip(" ,-–—")
    return line, ""


def _education(section_lines: list[str]) -> list[Education]:
    lines = [l.strip() for l in section_lines if l.strip()]
    if not lines:
        return []

    blocks: list[list[str]] = []
    current: list[str] = []
    for line in lines:
        current.append(line)
        if DATE_RANGE_RE.search(line):
            blocks.append(current)
            current = []
    if current:
        blocks.append(current)

    merged: list[list[str]] = []
    for block in blocks:
        if merged and not any(DEGREE_RE.search(l) or SCHOOL_RE.search(l) for l in block):
            merged[-1].extend(block)
        else:
            merged.append(block)

    entries: list[Education] = []
    for block in merged:
        text = " ".join(block)
        m = DATE_RANGE_RE.search(text)
        degree_line = next((l for l in block if DEGREE_RE.search(l)), "")
        school_line = next((l for l in block if SCHOOL_RE.search(l)), "")
        if not degree_line and not school_line:
            continue
        degree, field = _split_degree(degree_line or school_line)
        school = school_line if school_line and school_line != degree_line else ""
        if not school:
            school = next(
                (l for l in block if l != degree_line and not DATE_RANGE_RE.search(l)),
                "",
            )
        notes = " ".join(
            l for l in block
            if l not in {degree_line, school_line} and not DATE_RANGE_RE.search(l)
        ).strip()
        entries.append(Education(
            id="",
            school=school[:120],
            degree=degree[:80],
            field=field[:80],
            start=m.group(1) if m else "",
            end=m.group(2) if m else "",
            notes=notes[:200],
        ))
    return entries[:4]


def _projects(section_lines: list[str]) -> list[Project]:
    lines = [l.strip() for l in section_lines if l.strip()]
    if not lines:
        return []
    entries: list[Project] = []
    current: Project | None = None
    for line in lines:
        if not line:
            continue
        if BULLET_RE.match(line):
            bullet = BULLET_RE.sub("", line).strip()
            if current is not None and bullet:
                current.bullets.append(bullet)
            elif bullet:
                # orphan bullet -> new project with default name
                current = Project(id="", name="Project", link="", description="", bullets=[bullet], hidden_bullets=[])
                entries.append(current)
                current = None
            continue
        # non-bullet line: finalize previous project, start a new one
        if current is not None and (current.name or current.bullets):
            current.bullets = current.bullets[:8]
            entries.append(current)
        current = Project(id="", name=line[:120], link="", description="", bullets=[], hidden_bullets=[])
    if current is not None and (current.name or current.bullets):
        current.bullets = current.bullets[:8]
        entries.append(current)
    cleaned = [p for p in entries if (p.name or p.bullets)]
    return cleaned[:8]


def _certifications(section_lines: list[str]) -> list[Certification]:
    lines = [l.strip() for l in section_lines if l.strip()]
    if not lines:
        return []
    out: list[Certification] = []
    seen: set[str] = set()
    for line in lines:
        line = BULLET_RE.sub("", line).strip()
        if not line:
            continue
        # Strip a leading "Certifications:" style label.
        if ":" in line and line.split(":", 1)[0].strip().lower() in ("certifications", "certificates", "certs", "certification"):
            line = line.split(":", 1)[1].strip()
            if not line:
                continue
        # Skip non-certification activity lines (handled as achievements).
        low = line.split(":", 1)[0].strip().lower() if ":" in line else ""
        if low in ("hackathons", "hackathon", "leadership", "activities", "activity", "awards", "award", "honors"):
            continue
        # Split on semicolons for compact lists like "Cert A; Cert B".
        parts = [p.strip() for p in re.split(r"[;]", line) if p.strip()]
        if len(parts) == 1:
            parts = [line]
        for part in parts:
            # further split on " - " issuer patterns? keep simple: whole part as name
            name = part.strip(" .-–—•")
            if not name or len(name) > 120:
                continue
            key = name.lower()
            if key in seen:
                continue
            seen.add(key)
            out.append(Certification(id="", name=name, issuer="", date="", link="", notes=""))
    return out[:12]


def _achievements(section_lines: list[str]) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for line in section_lines:
        line = line.strip()
        if not line:
            continue
        bullet = BULLET_RE.sub("", line).strip()
        if not bullet:
            continue
        # Handle "Label: item1; item2" by splitting after the colon into separate achievements.
        if ":" in bullet and len(bullet.split(":", 1)[0].split()) <= 3:
            label = bullet.split(":", 1)[0].strip()
            rest = bullet.split(":", 1)[1].strip()
            for part in re.split(r"[;,]", rest):
                part = part.strip(" .-–—•")
                if part:
                    text = f"{label}: {part}" if label else part
                    if text.lower() not in seen:
                        seen.add(text.lower())
                        out.append(text)
        else:
            if bullet.lower() not in seen:
                seen.add(bullet.lower())
                out.append(bullet)
    return out[:20]


def _activities_as_achievements(section_lines: list[str]) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for line in section_lines:
        line = BULLET_RE.sub("", line).strip()
        if not line:
            continue
        if ":" in line:
            label = line.split(":", 1)[0].strip().lower()
            rest = line.split(":", 1)[1].strip()
            if label in ("certifications", "certificates", "certs", "certification"):
                continue
            if rest:
                text = f"{label.title()}: {rest}"
                if text.lower() not in seen:
                    seen.add(text.lower())
                    out.append(text)
        # lines without a colon are skipped here (already handled elsewhere)
    return out


def parse_resume_text(text: str) -> Resume:
    """Best-effort structure from raw resume text. Facts only, no invention."""
    text = (text or "").strip()
    lines = _clean_lines(text)
    preamble, sections, other_sections = _split_sections(lines)
    name, title = _name_title(preamble, text)
    email, phone, linkedin = _contact(text)
    location = _location("\n".join(preamble)) or _location(text)
    github_match = GITHUB_RE.search(text)
    github = github_match.group(0) if github_match else ""
    extra_links: list[str] = []
    for match in URL_RE.finditer(text):
        url = match.group(0).rstrip(".")
        low = url.lower()
        if "linkedin.com" in low or "github.com" in low:
            continue
        if url not in extra_links:
            extra_links.append(url)
    extra_links = extra_links[:10]
    # Custom sections from non-standard headings (publications, languages, etc.).
    custom_sections: list[CustomSection] = []
    for heading, sec_lines in other_sections.items():
        items = [BULLET_RE.sub("", l).strip() for l in sec_lines if l.strip()]
        items = [i for i in items if i]
        if items or heading:
            custom_sections.append(CustomSection(
                id="", title=heading.title() if heading else "Additional", items=items, hidden=False))

    return Resume(
        name=name,
        title=title,
        email=email,
        phone=phone,
        location=location,
        linkedin=linkedin,
        github=github,
        website="",
        links=extra_links,
        summary=_summary(sections.get("summary", []), preamble),
        skills=_skills(sections.get("skills", []), text),
        experience=_experience(sections.get("experience", []), text),
        education=_education(sections.get("education", [])),
        projects=_projects(sections.get("projects", [])),
        certifications=_certifications(sections.get("certifications", [])),
        achievements=_achievements(sections.get("achievements", [])) + _activities_as_achievements(sections.get("certifications", [])),
        customSections=custom_sections,
    )
