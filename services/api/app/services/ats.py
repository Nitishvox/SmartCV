"""Deterministic ATS scoring — plain code, never an LLM guess.

Two honestly-scoped scores:
  * format_score — does this resume survive machine extraction? (no JD needed)
  * match_score  — keyword + requirement overlap against ONE job description.

Every check carries its own weight, so the UI can show the math behind the
number instead of hiding it.
"""
from __future__ import annotations
import re
from ..models import Certification, CustomSection, Experience, Project, Resume, ScoreBreakdown

_WORD = re.compile(r"[a-z0-9][a-z0-9+#./-]{1,30}", re.I)

# Canonical skill name -> aliases a job posting or resume may use for it.
# Matching uses word boundaries on the lowercase text, so "java" never
# matches "javascript" and "go" is not listed (too noisy).
SKILL_ALIASES: dict[str, tuple[str, ...]] = {
    # Languages & markup
    "python": ("python",),
    "javascript": ("javascript", "js", "es6"),
    "typescript": ("typescript", "ts"),
    "java": ("java",),
    "c++": ("c++", "cpp"),
    "c#": ("c#", "csharp"),
    "ruby": ("ruby",),
    "php": ("php",),
    "kotlin": ("kotlin",),
    "swift": ("swift",),
    "scala": ("scala",),
    "golang": ("golang",),
    "rust": ("rust",),
    "sql": ("sql",),
    "nosql": ("nosql",),
    "bash": ("bash", "shell scripting"),
    "powershell": ("powershell",),
    "html": ("html", "html5"),
    "css": ("css", "css3"),
    "sass": ("sass", "scss"),
    # Frontend
    "react": ("react", "react.js", "reactjs"),
    "react native": ("react native",),
    "next.js": ("next.js", "nextjs", "next js"),
    "vue": ("vue", "vue.js", "vuejs"),
    "angular": ("angular", "angularjs"),
    "svelte": ("svelte", "sveltekit"),
    "redux": ("redux",),
    "tailwind": ("tailwind", "tailwind css", "tailwindcss"),
    "bootstrap": ("bootstrap",),
    "webpack": ("webpack",),
    "vite": ("vite",),
    "accessibility": ("accessibility", "a11y", "wcag"),
    "responsive design": ("responsive design", "responsive ui"),
    "ui/ux": ("ui/ux", "ui ux", "user interface"),
    "figma": ("figma",),
    "storybook": ("storybook",),
    "jest": ("jest",),
    "cypress": ("cypress",),
    "playwright": ("playwright",),
    # Backend
    "node.js": ("node.js", "nodejs", "node js"),
    "express": ("express", "express.js", "expressjs"),
    "fastapi": ("fastapi",),
    "django": ("django",),
    "flask": ("flask",),
    "spring boot": ("spring boot",),
    "rest api": ("rest api", "rest apis", "restful api", "restful apis", "restful"),
    "graphql": ("graphql",),
    "grpc": ("grpc",),
    "microservices": ("microservices", "microservice"),
    "api design": ("api design", "api development"),
    "websockets": ("websockets", "websocket"),
    "celery": ("celery",),
    "rabbitmq": ("rabbitmq",),
    "kafka": ("kafka", "apache kafka"),
    "authentication": ("authentication", "oauth", "jwt"),
    # Data & AI
    "machine learning": ("machine learning", "ml"),
    "deep learning": ("deep learning",),
    "nlp": ("nlp", "natural language processing"),
    "computer vision": ("computer vision",),
    "llm": ("llm", "llms", "large language model", "large language models"),
    "langchain": ("langchain",),
    "langgraph": ("langgraph",),
    "tensorflow": ("tensorflow",),
    "pytorch": ("pytorch",),
    "scikit-learn": ("scikit-learn", "sklearn"),
    "pandas": ("pandas",),
    "numpy": ("numpy",),
    "data analysis": ("data analysis", "data analytics"),
    "data engineering": ("data engineering",),
    "data visualization": ("data visualization", "data visualisation"),
    "etl": ("etl",),
    "spark": ("spark", "apache spark", "pyspark"),
    "airflow": ("airflow",),
    "dbt": ("dbt",),
    "snowflake": ("snowflake",),
    "databricks": ("databricks",),
    "tableau": ("tableau",),
    "power bi": ("power bi", "powerbi"),
    "excel": ("excel", "microsoft excel"),
    "statistics": ("statistics", "statistical analysis"),
    "a/b testing": ("a/b testing", "ab testing", "split testing"),
    # Cloud & DevOps
    "aws": ("aws", "amazon web services"),
    "azure": ("azure", "microsoft azure"),
    "gcp": ("gcp", "google cloud", "google cloud platform"),
    "docker": ("docker",),
    "kubernetes": ("kubernetes", "k8s"),
    "terraform": ("terraform",),
    "ansible": ("ansible",),
    "jenkins": ("jenkins",),
    "github actions": ("github actions",),
    "gitlab": ("gitlab", "gitlab ci"),
    "ci/cd": ("ci/cd", "cicd", "ci-cd", "continuous integration", "continuous delivery", "continuous deployment"),
    "linux": ("linux", "unix"),
    "monitoring": ("monitoring", "observability"),
    "grafana": ("grafana",),
    "prometheus": ("prometheus",),
    "serverless": ("serverless", "aws lambda"),
    # Databases
    "postgresql": ("postgresql", "postgres"),
    "mysql": ("mysql", "mariadb"),
    "mongodb": ("mongodb", "mongo"),
    "redis": ("redis",),
    "sqlite": ("sqlite",),
    "dynamodb": ("dynamodb",),
    "elasticsearch": ("elasticsearch", "opensearch"),
    "oracle": ("oracle",),
    # Testing & practice
    "git": ("git", "version control"),
    "agile": ("agile", "agile methodologies"),
    "scrum": ("scrum",),
    "kanban": ("kanban",),
    "jira": ("jira",),
    "confluence": ("confluence",),
    "testing": ("testing", "qa"),
    "unit testing": ("unit testing", "unit tests"),
    "automated testing": ("automated testing", "test automation"),
    "pytest": ("pytest",),
    "selenium": ("selenium",),
    "code review": ("code review", "code reviews"),
    "system design": ("system design", "distributed systems"),
    "debugging": ("debugging", "troubleshooting"),
    "documentation": ("documentation", "technical writing"),
    # Product, business & soft skills
    "project management": ("project management",),
    "product management": ("product management",),
    "stakeholder management": ("stakeholder management", "stakeholder communication"),
    "communication": ("communication", "communication skills"),
    "leadership": ("leadership", "team leadership"),
    "mentoring": ("mentoring", "mentorship"),
    "problem solving": ("problem solving", "problem-solving"),
    "teamwork": ("teamwork", "collaboration"),
    "time management": ("time management",),
    "customer service": ("customer service", "customer support"),
    "sales": ("sales", "sales development"),
    "marketing": ("marketing", "digital marketing"),
    "seo": ("seo", "search engine optimization"),
    "content marketing": ("content marketing", "content strategy"),
    "social media": ("social media",),
    "google analytics": ("google analytics",),
    "crm": ("crm",),
    "salesforce": ("salesforce",),
    "hubspot": ("hubspot",),
    "negotiation": ("negotiation",),
    "budgeting": ("budgeting", "budget management"),
    "forecasting": ("forecasting",),
    "accounting": ("accounting",),
    "financial analysis": ("financial analysis",),
    "quickbooks": ("quickbooks",),
    "sap": ("sap",),
    "recruiting": ("recruiting", "recruitment", "talent acquisition"),
    "onboarding": ("onboarding",),
    "training": ("training", "training and development"),
    "operations": ("operations",),
    "supply chain": ("supply chain",),
    "logistics": ("logistics",),
    # Design
    "user research": ("user research",),
    "prototyping": ("prototyping",),
    "wireframing": ("wireframing", "wireframes"),
    "design systems": ("design systems", "design system"),
    "usability testing": ("usability testing",),
    "adobe creative suite": ("adobe creative suite", "photoshop", "illustrator"),
    "sketch": ("sketch",),
    "canva": ("canva",),
}

# Public plain list kept for docs and older imports.
SKILL_LEXICON = list(SKILL_ALIASES.keys())

_STOP = {
    "the", "and", "you", "will", "with", "for", "our", "team", "role", "job",
    "required", "years", "experience", "work", "ability", "strong", "this",
    "that", "have", "from", "your", "are", "who", "what", "requirements",
    "responsibilities", "preferred", "qualifications", "candidate", "skills",
    "including", "working", "using", "build", "help", "join", "looking",
    "seeking", "company", "benefits", "salary", "apply", "applicants",
    "opportunity", "about", "into", "will", "well", "also", "more", "than",
    "within", "across", "other", "such", "must", "should", "would", "plus",
}

_TITLE_ROLE_RE = re.compile(
    r"(?i)\b(engineer|developer|designer|manager|analyst|scientist|specialist|"
    r"consultant|lead|architect|marketer|recruiter|writer|accountant|nurse|"
    r"teacher|intern|associate|coordinator|director|administrator|strategist|"
    r"researcher|technician|supervisor|representative|officer)\b"
)
_TITLE_SPLIT_RE = re.compile(r"\s+[—–|]\s+|\s+-\s+|\s+at\s+", re.I)

_PREFERRED_HEADING = re.compile(
    r"(?im)^\s*(?:nice[- ]to[- ]have|preferred(?:\s+qualifications|\s+skills)?|"
    r"bonus(?:\s+points)?|good[- ]to[- ]have|desired(?:\s+skills)?)\b[^\n]*$"
)
_PREFERRED_INLINE = re.compile(
    r"(?i)\b(?:nice[- ]to[- ]have|preferred qualifications|bonus points|"
    r"good[- ]to[- ]have|desired skills)\b"
)
_YEARS_RE = re.compile(
    r"\b(\d{1,2})\s*\+?\s*(?:[-–—]\s*\d{1,2}\s*\+?\s*)?(?:years?|yrs?)\b", re.I
)
_SENIORITY_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (label, re.compile(pat, re.I))
    for label, pat in [
        ("intern", r"\b(?:intern|internship)\b"),
        ("junior", r"\b(?:junior|jr\.?|entry[- ]level|graduate)\b"),
        ("senior", r"\b(?:senior|sr\.?)\b"),
        ("staff", r"\bstaff\b"),
        ("principal", r"\bprincipal\b"),
        ("lead", r"\blead\b"),
        ("manager", r"\b(?:manager|director|head of|vp|chief)\b"),
    ]
]

_WEAK_OPENERS = re.compile(
    r"(?i)^(?:responsible for|worked on|helped (?:with|to)|assisted (?:with|in)|"
    r"duties included|tasked with|in charge of|participated in|involved in|handled)\b"
)
_METRIC_RE = re.compile(r"\d|%|\$")


def _alias_pattern(alias: str) -> re.Pattern[str]:
    parts = [re.escape(p) for p in alias.lower().split()]
    body = r"[\s\-]+".join(parts) if len(parts) > 1 else parts[0]
    return re.compile(r"(?<![a-z0-9])" + body + r"(?![a-z0-9])")


_SKILL_PATTERNS: dict[str, list[re.Pattern[str]]] = {
    canonical: [_alias_pattern(alias) for alias in aliases]
    for canonical, aliases in SKILL_ALIASES.items()
}


def tokenize(text: str) -> set[str]:
    return {t.lower() for t in _WORD.findall(text or "")}


def visible_bullets(exp: Experience) -> list[str]:
    """Bullets shown on the current tailored version (hidden ones are skipped)."""
    hidden = set(exp.hidden_bullets or [])
    return [b for i, b in enumerate(exp.bullets) if i not in hidden and b.strip()]


def visible_project_bullets(proj: "Project") -> list[str]:
    hidden = set(proj.hidden_bullets or [])
    return [b for i, b in enumerate(proj.bullets) if i not in hidden and b.strip()]


def _first_match(text_low: str, patterns: list[re.Pattern[str]]) -> int:
    best = -1
    for pat in patterns:
        m = pat.search(text_low)
        if m and (best == -1 or m.start() < best):
            best = m.start()
    return best


def _has_skill(canonical: str, text_low: str) -> bool:
    return _first_match(text_low, _SKILL_PATTERNS[canonical]) != -1


def _skills_in_text(text: str) -> list[tuple[int, str]]:
    low = (text or "").lower()
    found: list[tuple[int, str]] = []
    for canonical, patterns in _SKILL_PATTERNS.items():
        pos = _first_match(low, patterns)
        if pos != -1:
            found.append((pos, canonical))
    found.sort(key=lambda item: (item[0], item[1]))
    return found


def _extract_title(jd: str) -> str:
    m = re.search(r"(?im)^\s*(?:job title|title|position|role)\s*[:\-]\s*(.+)$", jd or "")
    title = m.group(1).strip() if m else ""
    if not title:
        for line in (jd or "").splitlines()[:10]:
            line = line.strip().strip("#*-• ")
            if not line or line.endswith(":") or len(line) > 80 or len(line) < 3:
                continue
            if _TITLE_ROLE_RE.search(line):
                title = line
                break
    if not title:
        for line in (jd or "").splitlines()[:6]:
            line = line.strip()
            if 3 < len(line) <= 70 and not line.endswith(":") and not line.endswith("."):
                title = line
                break
    title = _TITLE_SPLIT_RE.split(title, maxsplit=1)[0].strip(" -–—|")
    return title[:80]


def _extract_seniority(text: str) -> str:
    for label, pat in _SENIORITY_PATTERNS:
        if pat.search(text or ""):
            return label
    return ""


def _extract_years(jd: str) -> int | None:
    m = _YEARS_RE.search(jd or "")
    if not m:
        return None
    try:
        return int(m.group(1))
    except ValueError:
        return None


def _fallback_keywords(jd: str) -> list[str]:
    freq: dict[str, int] = {}
    for token in tokenize(jd):
        if len(token) >= 4 and token not in _STOP and not token.isdigit():
            freq[token] = freq.get(token, 0) + 1
    return [w for w, _ in sorted(freq.items(), key=lambda kv: (-kv[1], kv[0]))[:12]]


def extract_jd_profile(jd: str) -> dict:
    """Pull the job title, seniority, years and skill split from a posting.

    Skills before a "Nice to have / Preferred / Bonus" heading count as
    required; skills first seen after it count as preferred. Aliases such as
    "Postgres", "K8s" and "JS" map to one canonical skill name.
    """
    text = jd or ""
    title = _extract_title(text)
    seniority = _extract_seniority(title or text[:400])
    years = _extract_years(text)

    preferred_from: int | None = None
    for pat in (_PREFERRED_HEADING, _PREFERRED_INLINE):
        m = pat.search(text)
        if m and (preferred_from is None or m.start() < preferred_from):
            preferred_from = m.start()

    required: list[str] = []
    preferred: list[str] = []
    seen: set[str] = set()
    for pos, canonical in _skills_in_text(text):
        if canonical in seen:
            continue
        seen.add(canonical)
        if preferred_from is not None and pos >= preferred_from:
            preferred.append(canonical)
        else:
            required.append(canonical)

    if not required and not preferred:
        required = _fallback_keywords(text)

    return {
        "title": title,
        "seniority": seniority,
        "years": years,
        "required": required,
        "preferred": preferred,
        "skills": required + preferred,
    }


def extract_jd_skills(jd: str) -> tuple[str, list[str]]:
    profile = extract_jd_profile(jd)
    return profile["title"], profile["skills"]


def resume_text(r: Resume) -> str:
    """Plain text of the visible resume content — the basis of all scoring."""
    parts = [r.name, r.title, r.summary, " ".join(r.skills)]
    for e in r.experience:
        parts += [e.role, e.company, e.location, " ".join(visible_bullets(e))]
    for e in r.education:
        parts += [e.school, e.degree, e.field, e.notes]
    for p in r.projects:
        parts += [p.name, p.description, p.link, " ".join(visible_project_bullets(p))]
    for c in r.certifications:
        parts += [c.name, c.issuer, c.date, c.notes, c.link]
    parts += list(r.achievements or [])
    for s in r.customSections:
        if not s.hidden:
            parts += [s.title] + list(s.items)
    return "\n".join(p for p in parts if p)


def _all_bullets(r: Resume) -> list[str]:
    bullets: list[str] = []
    for e in r.experience:
        bullets += visible_bullets(e)
    for p in r.projects:
        bullets += visible_project_bullets(p)
    return bullets


def _bullet_stats(r: Resume) -> tuple[int, int, int, int]:
    """(total, quantified, strong openings, readable length) visible bullets."""
    bullets = _all_bullets(r)
    total = len(bullets)
    quantified = sum(1 for b in bullets if _METRIC_RE.search(b))
    strong = sum(1 for b in bullets if not _WEAK_OPENERS.search(b.strip()))
    readable = sum(1 for b in bullets if 6 <= len(b.split()) <= 35)
    return total, quantified, strong, readable


def format_score(r: Resume) -> tuple[int, list[ScoreBreakdown]]:
    """Parsing survivability — no job description required."""
    checks: list[ScoreBreakdown] = []

    def add(label: str, ratio: float, weight: int, detail: str) -> None:
        ratio = max(0.0, min(1.0, ratio))
        checks.append(ScoreBreakdown(label=label, score=round(ratio * 100), max=100, weight=weight, detail=detail))

    contact_hits = [v for v in (r.email, r.phone) if v.strip()]
    add("Contact details", len(contact_hits) / 2, 15,
        "Email and phone present" if len(contact_hits) == 2
        else f"{len(contact_hits)} of 2 — add {'an email' if not r.email.strip() else 'a phone number'}")

    sections = {
        "Summary": bool(r.summary.strip()),
        "Skills": bool(r.skills),
        "Experience": bool(r.experience),
        "Education": bool(r.education),
    }
    missing_sections = [k for k, ok in sections.items() if not ok]
    add("Standard section headings", sum(sections.values()) / 4, 15,
        "Summary, Skills, Experience, Education present" if not missing_sections
        else "Missing: " + ", ".join(missing_sections))

    dated = sum(1 for e in r.experience if (e.start.strip() or e.end.strip()))
    add("Parseable dates", dated / len(r.experience) if r.experience else 0, 15,
        f"{dated} of {len(r.experience)} roles have dates" if r.experience
        else "Add at least one role with dates")

    words = len(resume_text(r).split())
    if words < 250:
        depth_detail = f"{words} words — aim for 250–650"
    elif words > 800:
        depth_detail = f"{words} words — trim to 1–2 pages"
    else:
        depth_detail = f"{words} words"
    add("Content depth", min(words, 250) / 250, 15, depth_detail)

    skill_count = len([s for s in r.skills if s.strip()])
    add("Plain-text skills", min(skill_count, 8) / 8, 10,
        f"{skill_count} skills listed" if skill_count >= 8
        else f"{skill_count} skills — list 8–15 as plain text")

    total, quantified, strong, readable = _bullet_stats(r)
    if total == 0:
        add("Quantified results", 0, 10, "Add at least one bullet with a number, %, or $ result")
        add("Strong bullet openings", 0, 10, "No bullets to check yet")
        add("Readable bullet length", 0, 10, "No bullets to check yet")
    else:
        add("Quantified results", quantified / total, 10,
            f"{quantified} of {total} bullets include a number, %, or $ result")
        add("Strong bullet openings", strong / total, 10,
            f"{strong} of {total} bullets avoid weak openers like “Responsible for”")
        add("Readable bullet length", readable / total, 10,
            f"{readable} of {total} bullets are 6–35 words")

    total_weight = max(sum(c.weight for c in checks), 1)
    score = round(sum(c.score * c.weight for c in checks) / total_weight)
    return score, checks


def match_score(r: Resume, jd: str) -> tuple[int, list[str], list[str], list[ScoreBreakdown]]:
    """Keyword + requirement overlap against one specific JD.

    Returns (score, matched, missing, breakdown). Weighted: keyword coverage
    35%, skills coverage 20%, title alignment 15%, section completeness 10%,
    date consistency 10%, quantified impact 10%.
    """
    profile = extract_jd_profile(jd)
    skills: list[str] = profile["skills"]

    resume_low = resume_text(r).lower()
    have = tokenize(resume_low)
    user_skills = {s.lower().strip() for s in r.skills if s.strip()}
    skills_low = " ".join(r.skills).lower()

    matched, missing = [], []
    for s in skills:
        if (_has_skill(s, resume_low) or s in have
                or all(part in have for part in s.split())):
            matched.append(s)
        else:
            missing.append(s)

    breakdown: list[ScoreBreakdown] = []

    def add(label: str, ratio: float, weight: int, detail: str) -> None:
        ratio = max(0.0, min(1.0, ratio))
        breakdown.append(ScoreBreakdown(label=label, score=round(ratio * 100), max=100, weight=weight, detail=detail))

    add("Keyword coverage", len(matched) / max(len(skills), 1), 35,
        f"{len(matched)} of {len(skills)} job keywords found on your resume"
        if skills else "No readable keywords detected in the posting")

    in_list = sum(1 for s in skills
                  if s in user_skills or _has_skill(s, skills_low))
    add("Skills coverage", in_list / max(len(skills), 1), 20,
        f"{in_list} of {len(skills)} job skills appear in your Skills list")

    title = profile["title"]
    title_words = [w for w in tokenize(title) if len(w) > 2 and w not in _STOP]
    title_hits = sum(1 for w in title_words if w in have)
    if title_words:
        add("Title alignment", title_hits / len(title_words), 15,
            f"Matches job title: “{title}”" if title_hits == len(title_words)
            else f"{title_hits} of {len(title_words)} job-title words appear in your resume (“{title}”)")
    else:
        add("Title alignment", 0.0, 15,
            f"Matches job title: “{title}”" if title and title.lower() in resume_low
            else (f"Job title “{title}” not found in your resume" if title
                  else "No job title detected in the posting"))

    section_hits = sum(bool(v) for v in (r.summary.strip(), r.skills, r.experience, r.education))
    add("Section completeness", section_hits / 4, 10, f"{section_hits} of 4 core sections present")

    dated = sum(1 for e in r.experience if e.start.strip() and e.end.strip())
    add("Date consistency", dated / len(r.experience) if r.experience else 0, 10,
        f"{dated} of {len(r.experience)} roles have start and end dates")

    total, quantified, _, _ = _bullet_stats(r)
    add("Quantified impact", quantified / total if total else 0, 10,
        f"{quantified} of {total} bullets include a measurable result" if total
        else "No bullets to check yet")

    score = round(sum(b.score * b.weight for b in breakdown) / 100)
    return score, matched, missing, breakdown
