"""AI command bar — one plain command becomes reviewable resume edits.

Two paths:
  * Groq: the model returns JSON actions (summary, skills, bullets, section
    order, style). The prompt forbids invented facts.
  * Local fallback: a small set of deterministic commands (summary, skills,
    one page, section order, hide/show, style) built only from resume facts.

Every action is a suggestion. The browser shows it and the user applies it.
Nothing is written to the resume here.
"""
from __future__ import annotations
import json
import os
import re

from ..models import (
    AICommandAction, AICommandResult, DEFAULT_MODEL, DesignState, Resume,
)
from . import ats, safety
from .groq_context import COMMAND_JD_CHARS, COMMAND_RESUME_CHARS, clip, invoke_with_retry

SECTIONS = ("summary", "skills", "experience", "education", "projects", "certifications", "achievements")
KINDS = SECTIONS + (
    "title", "contact", "bullet", "section_order", "hidden_sections",
    "density", "font", "heading", "accent",
)

_FILL_RE = re.compile(r"\bfill\b|\bfull page\b|\bmore content\b|\badd content\b")

_SECTION_WORDS = {
    "summary": "summary",
    "profile": "summary",
    "objective": "summary",
    "intro": "summary",
    "skills": "skills",
    "skill": "skills",
    "experience": "experience",
    "work": "experience",
    "jobs": "experience",
    "roles": "experience",
    "education": "education",
    "school": "education",
    "degree": "education",
    "projects": "projects",
    "project": "projects",
    "portfolio": "projects",
    "certifications": "certifications",
    "certification": "certifications",
    "certificate": "certifications",
    "certificates": "certifications",
    "course": "certifications",
    "achievements": "achievements",
    "achievement": "achievements",
    "awards": "achievements",
    "award": "achievements",
}

_COLORS = {
    "green": "#0d5c4a", "teal": "#0d5c4a", "navy": "#1e3a8a", "blue": "#1e3a8a",
    "red": "#7f1d1d", "burgundy": "#7f1d1d", "purple": "#581c87", "plum": "#581c87",
    "amber": "#92400e", "orange": "#92400e", "slate": "#334155", "grey": "#334155",
    "gray": "#334155", "black": "#1f2937", "charcoal": "#1f2937", "ocean": "#0c4a6e",
    "forest": "#14532d", "rose": "#9f1239", "pink": "#9f1239",
}

COMMAND_SYSTEM_PROMPT = """You are SmartCV's command agent. The candidate types one command; you return resume edits as JSON.

Reply with JSON only, exactly this shape:
{"reply": "<one short sentence for the candidate>", "actions": [ ... ]}

Allowed actions (use only what the command asks for, max 6):
{"kind":"summary","text":"<new summary>"}
{"kind":"title","text":"<headline under the name>"}
{"kind":"contact","field":"linkedin|github|website|email|phone|location","text":"<value>"}
{"kind":"skills","items":["<skill>", "..."]}
{"kind":"bullet","exp_index":<role index>,"project_index":<project index or -1>,"bullet_index":<index, or -1 to add>,"text":"<bullet>"}
{"kind":"section_order","order":["summary","skills","experience","education","projects","certifications","achievements"]}
{"kind":"hidden_sections","hidden":["summary","skills","experience","education"]}
{"kind":"density","value":"compact|normal|relaxed"}
{"kind":"font","value":"auto|serif|sans"}
{"kind":"heading","value":"auto|rule|band|caps"}
{"kind":"accent","value":"auto|#0d5c4a"}

Hard rules:
1. Use only facts that appear in the candidate's resume or in the command itself. Never invent employers, dates, numbers, metrics, tools, skills or links.
2. A skill may go in "skills" only if the resume text already shows it.
3. If the command needs information you do not have (a link, a number, a result), return no actions and ask for it in "reply".
4. Keep the candidate's own wording where it is already clear. No first person.
5. Never say you changed, saved or updated the resume. You only propose edits; the candidate applies them.
6. If the command is unclear, ask one short question and return no actions.
7. "Fill the page" means: write a summary from resume facts, list skills the resume already proves, and tighten spacing. It never means inventing work.
8. If the command asks to move, hide or show a section, return the matching section_order or hidden_sections action directly. Do not ask the candidate to confirm the order.
Reply with the JSON object only."""

# Edits that are plain rules, not writing. They always land, even if the model skips them.
MECHANICAL = ("section_order", "hidden_sections", "density", "font", "heading", "accent")


def _join(items: list[str]) -> str:
    items = [i for i in items if i]
    if not items:
        return ""
    if len(items) == 1:
        return items[0]
    return ", ".join(items[:-1]) + " and " + items[-1]


def _sections_in(text: str) -> list[str]:
    found: list[tuple[int, str]] = []
    for word, section in _SECTION_WORDS.items():
        m = re.search(rf"\b{word}\b", text)
        if m and section not in [s for _, s in found]:
            found.append((m.start(), section))
    found.sort()
    return [s for _, s in found]


def _skill_on_resume(skill: str, resume_low: str) -> bool:
    low = skill.lower().strip()
    if not low:
        return False
    if low in resume_low:
        return True
    return low in ats.SKILL_ALIASES and ats._has_skill(low, resume_low)


def _summary_from_facts(r: Resume) -> str:
    """Build a summary only from what the resume already says."""
    if r.summary.strip():
        text = re.sub(r"(?i)^(?:i am|i'm|i was|i)\s+", "", r.summary.strip())
        text = re.sub(r"(?i)\bresponsible for\b", "Owned", text)
        text = re.sub(r"(?i)\bhelped with\b", "Supported", text)
        text = re.sub(r"\s+", " ", text).strip()
        return text[:1].upper() + text[1:] if text else ""
    role = r.title.strip()
    if not role and r.experience:
        role = r.experience[0].role.strip()
    skills = [s.strip() for s in r.skills if s.strip()][:5]
    if not role and not skills:
        return ""
    if role and skills:
        return f"{role} with hands-on work in {_join(skills)}."
    if role:
        return f"{role}."
    return f"Hands-on work in {_join(skills)}."


def _unlisted_skills(r: Resume) -> list[str]:
    """Skills the resume text already shows but the Skills list leaves out."""
    listed = {s.lower().strip() for s in r.skills if s.strip()}
    text = ats.resume_text(r).lower()
    found: list[str] = []
    for canonical in ats.SKILL_ALIASES:
        if canonical in listed or canonical in found:
            continue
        if ats._has_skill(canonical, text):
            found.append(canonical)
    return found[:8]


def _weak_bullet_actions(r: Resume) -> list[AICommandAction]:
    actions: list[AICommandAction] = []
    for ei, exp in enumerate(r.experience):
        hidden = set(exp.hidden_bullets or [])
        for bi, bullet in enumerate(exp.bullets):
            if bi in hidden or not bullet.strip():
                continue
            if not ats._WEAK_OPENERS.search(bullet.strip()):
                continue
            text = ats._WEAK_OPENERS.sub("", bullet.strip()).strip()
            text = re.sub(r"(?i)^helped with\s+", "Supported ", text)
            if not text:
                continue
            text = text[:1].upper() + text[1:]
            actions.append(AICommandAction(
                kind="bullet", exp_index=ei, bullet_index=bi, text=text,
                label=f"Tighten bullet {bi + 1} in {exp.role or f'role {ei + 1}'}",
            ))
            if len(actions) >= 4:
                return actions
    return actions


def _weak_project_bullet_actions(r: Resume) -> list[AICommandAction]:
    actions: list[AICommandAction] = []
    for pi, proj in enumerate(r.projects):
        hidden = set(proj.hidden_bullets or [])
        for bi, bullet in enumerate(proj.bullets):
            if bi in hidden or not bullet.strip():
                continue
            if not ats._WEAK_OPENERS.search(bullet.strip()):
                continue
            text = ats._WEAK_OPENERS.sub("", bullet.strip()).strip()
            text = re.sub(r"(?i)^helped with\s+", "Supported ", text)
            if not text:
                continue
            text = text[:1].upper() + text[1:]
            actions.append(AICommandAction(
                kind="bullet", exp_index=-1, project_index=pi, bullet_index=bi, text=text,
                label=f"Tighten bullet {bi + 1} in {proj.name or f'project {pi + 1}'}",
            ))
            if len(actions) >= 4:
                return actions
    return actions


def _local_command(r: Resume, jd: str, command: str, design: DesignState) -> AICommandResult:
    cmd = command.lower().strip()
    actions: list[AICommandAction] = []
    notes: list[str] = []
    order = [s for s in design.section_order if s in SECTIONS] or list(SECTIONS)
    for s in SECTIONS:
        if s not in order:
            order.append(s)
    sections = _sections_in(cmd)

    # ---------------------------------------------------------------- style
    if re.search(r"\b(one|1)[- ]page\b|\b(one|1)\s+page\b|\bfit\b|\bcompact\b|\btight\b|\bshorter\b|\bshorten\b|\breduce\b|\bfewer\b|\bless space\b|\bsqueeze\b|\boverleaf\b|\blatex\b", cmd):
        if design.density != "compact":
            actions.append(AICommandAction(kind="density", value="compact", label="Spacing: compact"))
    if re.search(r"\bmore space\b|\brelaxed\b|\bairy\b|\bspread out\b|\blooser\b", cmd):
        if design.density != "relaxed":
            actions.append(AICommandAction(kind="density", value="relaxed", label="Spacing: relaxed"))
    if re.search(r"\bserif\b", cmd) and design.font != "serif":
        actions.append(AICommandAction(kind="font", value="serif", label="Font: serif"))
    if re.search(r"\bsans\b", cmd) and design.font != "sans":
        actions.append(AICommandAction(kind="font", value="sans", label="Font: sans"))
    if re.search(r"\bband\b|\bfilled\b", cmd) and design.heading != "band":
        actions.append(AICommandAction(kind="heading", value="band", label="Heading: filled band"))
    if re.search(r"\bcaps\b|\buppercase\b", cmd) and design.heading != "caps":
        actions.append(AICommandAction(kind="heading", value="caps", label="Heading: plain caps"))
    if re.search(r"\brule\b|\bunderline\b|\bline under\b", cmd) and design.heading != "rule":
        actions.append(AICommandAction(kind="heading", value="rule", label="Heading: rule"))
    if re.search(r"\bcolou?r\b|\baccent\b|\btheme\b", cmd):
        for name, hex_value in _COLORS.items():
            if re.search(rf"\b{name}\b", cmd) and design.accent != hex_value:
                actions.append(AICommandAction(kind="accent", value=hex_value, label=f"Accent: {name}"))
                break

    # ------------------------------------------------------- section order
    if sections and re.search(
            r"\bmove\b|\bput\b|\border\b|\bfirst\b|\blast\b|\babove\b|\bbelow\b|\bbefore\b|"
            r"\bafter\b|\bup\b|\bdown\b|\btop\b|\bbottom\b", cmd):
        target = sections[0]
        new_order = list(order)
        if len(sections) >= 2 and re.search(r"\babove\b|\bbefore\b|\bahead of\b", cmd):
            other = sections[1]
            new_order.remove(target)
            new_order.insert(new_order.index(other), target)
        elif len(sections) >= 2 and re.search(r"\bbelow\b|\bafter\b|\bunder\b", cmd):
            other = sections[1]
            new_order.remove(target)
            new_order.insert(new_order.index(other) + 1, target)
        elif re.search(r"\bfirst\b|\btop\b|\bstart\b", cmd):
            new_order.remove(target)
            new_order.insert(0, target)
        elif re.search(r"\blast\b|\bbottom\b|\bend\b", cmd):
            new_order.remove(target)
            new_order.append(target)
        elif re.search(r"\bup\b|\bhigher\b", cmd):
            i = new_order.index(target)
            if i > 0:
                new_order[i - 1], new_order[i] = new_order[i], new_order[i - 1]
        elif re.search(r"\bdown\b|\blower\b", cmd):
            i = new_order.index(target)
            if i < len(new_order) - 1:
                new_order[i + 1], new_order[i] = new_order[i], new_order[i + 1]
        if new_order != order:
            actions.append(AICommandAction(
                kind="section_order", order=new_order,
                label="Section order: " + " → ".join(new_order)))

    # ------------------------------------------------------ hide and show
    if sections and re.search(r"\bhide\b|\bremove\b|\bdrop\b", cmd):
        hidden = list(design.hidden_sections)
        for s in sections:
            if s not in hidden:
                hidden.append(s)
        if hidden != list(design.hidden_sections):
            actions.append(AICommandAction(
                kind="hidden_sections", hidden=hidden,
                label="Hide: " + ", ".join(s for s in sections if s in hidden)))
    if sections and re.search(r"\bshow\b|\bunhide\b|\bbring back\b|\badd back\b", cmd):
        hidden = [s for s in design.hidden_sections if s not in sections]
        if hidden != list(design.hidden_sections):
            actions.append(AICommandAction(
                kind="hidden_sections", hidden=hidden,
                label="Show: " + ", ".join(sections)))

    # -------------------------------------------------------------- summary
    wants_summary = bool(re.search(r"\bsummary\b|\bprofile\b|\bobjective\b|\bintro\b|\babout me\b", cmd))
    wants_fill = bool(_FILL_RE.search(cmd))
    if wants_fill and design.density != "compact":
        actions.append(AICommandAction(kind="density", value="compact", label="Spacing: compact"))
    if wants_summary or wants_fill:
        text = _summary_from_facts(r)
        if text and text != r.summary.strip():
            status, flag_notes = safety.check(r.summary, text, {s.lower() for s in r.skills})
            actions.append(AICommandAction(
                kind="summary", text=text, label="Replace summary",
                flagged=status == "flagged", notes=flag_notes))

    # --------------------------------------------------------------- skills
    if re.search(r"\bskills?\b", cmd) or wants_fill:
        found = _unlisted_skills(r)
        if found:
            actions.append(AICommandAction(
                kind="skills", items=found,
                label=f"Add {len(found)} skill(s) your resume already shows"))
        elif re.search(r"\bskills?\b", cmd):
            notes.append("No unlisted skills found in your resume text. Add the skill in Content if you have it.")

    # -------------------------------------------------------------- bullets
    if re.search(r"\bbullets?\b|\bdescribe\b|\bdescription\b|\bstronger\b|\brewrite\b", cmd):
        bullet_actions = _weak_bullet_actions(r)
        bullet_actions += _weak_project_bullet_actions(r)
        if bullet_actions:
            actions += bullet_actions
        else:
            notes.append("No weak bullet openings found. Use AI Builder to write new descriptions from your own words.")

    # ---------------------------------------------------------------- links
    if re.search(r"\blinks?\b|\blinkedin\b|\bgithub\b|\bportfolio\b|\bwebsite\b", cmd):
        notes.append(
            "Send your links in the AI Builder chat (LinkedIn, GitHub, portfolio). "
            "I do not guess links.")

    # --------------------------------------------------------------- reply
    if actions:
        reply = f"Here are {len(actions)} edit(s) from your own resume. Check each one, then apply."
    elif notes:
        reply = notes[0]
    else:
        reply = (
            "I can do these from your resume alone: write a summary, list skills your text "
            "already shows, tighten bullet openings, move or hide sections, and change spacing, "
            "font, heading or accent. Try: “fill my page” or “move education up”.")

    return AICommandResult(
        reply=reply, actions=actions, mode="local-fallback",
        warnings=["No Groq key — used the built-in command engine (resume facts only)."] + notes[:2],
    )


def _label_for(action: AICommandAction) -> str:
    if action.label:
        return action.label
    if action.kind == "summary":
        return "Replace summary"
    if action.kind == "title":
        return "Set headline"
    if action.kind == "contact":
        return f"Set {action.field}"
    if action.kind == "skills":
        return f"Add {len(action.items)} skill(s)"
    if action.kind == "bullet":
        return "Replace bullet" if action.bullet_index >= 0 else "Add bullet"
    if action.kind == "section_order":
        return "Section order: " + " → ".join(action.order)
    if action.kind == "hidden_sections":
        return "Hide: " + ", ".join(action.hidden) if action.hidden else "Show all sections"
    return f"{action.kind}: {action.value}"


def _sanitize(raw_actions: list, r: Resume, design: DesignState) -> tuple[list[AICommandAction], list[str]]:
    """Keep only safe, valid actions. Drop anything that invents facts."""
    out: list[AICommandAction] = []
    warnings: list[str] = []
    resume_low = ats.resume_text(r).lower()
    allowed_skills = {s.lower() for s in r.skills}
    order = [s for s in design.section_order if s in SECTIONS] or list(SECTIONS)
    for s in SECTIONS:
        if s not in order:
            order.append(s)

    for raw in (raw_actions or [])[:6]:
        if not isinstance(raw, dict):
            continue
        kind = str(raw.get("kind", "")).strip().lower()
        if kind not in KINDS:
            continue
        if kind in ("summary", "title"):
            text = str(raw.get("text", "")).strip()[:1200]
            if not text:
                continue
            original = r.summary if kind == "summary" else r.title
            if text == original.strip():
                continue  # nothing to change
            status, notes = safety.check(original, text, allowed_skills)
            out.append(AICommandAction(
                kind=kind, text=text, flagged=status == "flagged", notes=notes,
                label="Replace summary" if kind == "summary" else "Set headline"))
        elif kind == "contact":
            field = str(raw.get("field", "")).strip().lower()
            text = str(raw.get("text", "")).strip()[:300]
            if field not in ("linkedin", "github", "website", "email", "phone", "location") or not text:
                continue
            out.append(AICommandAction(kind="contact", field=field, text=text, label=f"Set {field}"))
        elif kind == "skills":
            items = [str(i).strip()[:60] for i in (raw.get("items") or []) if str(i).strip()]
            not_shown = [i for i in items if not _skill_on_resume(i, resume_low)]
            already = [i for i in items
                       if i not in not_shown and i.lower().strip() in allowed_skills]
            kept = [i for i in items if i not in not_shown and i not in already]
            if not_shown:
                warnings.append(
                    "Dropped skill(s) your resume does not show: " + ", ".join(not_shown[:5]) + ".")
            if kept:
                out.append(AICommandAction(
                    kind="skills", items=kept[:12],
                    label=f"Add {len(kept[:12])} skill(s) your resume already shows"))
        elif kind == "bullet":
            try:
                ei = int(raw.get("exp_index", -1))
                pi = int(raw.get("project_index", -1))
                bi = int(raw.get("bullet_index", -1))
            except (TypeError, ValueError):
                continue
            text = str(raw.get("text", "")).strip()[:600]
            if not text:
                continue
            if pi >= 0:
                if pi >= len(r.projects):
                    continue
                original = ""
                if 0 <= bi < len(r.projects[pi].bullets):
                    original = r.projects[pi].bullets[bi]
                status, notes = safety.check(original, text, allowed_skills)
                name = r.projects[pi].name or f"project {pi + 1}"
                out.append(AICommandAction(
                    kind="bullet", exp_index=-1, project_index=pi, bullet_index=bi, text=text,
                    flagged=status == "flagged", notes=notes,
                    label=(f"Replace bullet {bi + 1} in {name}" if bi >= 0 else f"Add bullet to {name}")))
            else:
                if ei < 0 or ei >= len(r.experience):
                    continue
                original = ""
                if 0 <= bi < len(r.experience[ei].bullets):
                    original = r.experience[ei].bullets[bi]
                status, notes = safety.check(original, text, allowed_skills)
                role = r.experience[ei].role or f"role {ei + 1}"
                out.append(AICommandAction(
                    kind="bullet", exp_index=ei, project_index=-1, bullet_index=bi, text=text,
                    flagged=status == "flagged", notes=notes,
                    label=(f"Replace bullet {bi + 1} in {role}" if bi >= 0 else f"Add bullet to {role}")))
        elif kind == "section_order":
            wanted = [str(s).strip().lower() for s in (raw.get("order") or [])]
            new_order = [s for s in wanted if s in SECTIONS]
            for s in order:
                if s not in new_order:
                    new_order.append(s)
            if new_order != order:
                out.append(AICommandAction(
                    kind="section_order", order=new_order,
                    label="Section order: " + " → ".join(new_order)))
        elif kind == "hidden_sections":
            hidden = [str(s).strip().lower() for s in (raw.get("hidden") or []) if str(s).strip().lower() in SECTIONS]
            if hidden != list(design.hidden_sections):
                out.append(AICommandAction(
                    kind="hidden_sections", hidden=hidden,
                    label=("Hide: " + ", ".join(hidden)) if hidden else "Show all sections"))
        elif kind == "density":
            value = str(raw.get("value", "")).strip().lower()
            if value in ("compact", "normal", "relaxed") and value != design.density:
                out.append(AICommandAction(kind="density", value=value, label=f"Spacing: {value}"))
        elif kind == "font":
            value = str(raw.get("value", "")).strip().lower()
            if value in ("auto", "serif", "sans") and value != design.font:
                out.append(AICommandAction(kind="font", value=value, label=f"Font: {value}"))
        elif kind == "heading":
            value = str(raw.get("value", "")).strip().lower()
            if value in ("auto", "rule", "band", "caps") and value != design.heading:
                out.append(AICommandAction(kind="heading", value=value, label=f"Heading: {value}"))
        elif kind == "accent":
            value = str(raw.get("value", "")).strip()
            if value == "auto" or re.fullmatch(r"#[0-9a-fA-F]{6}", value):
                if value != design.accent:
                    out.append(AICommandAction(kind="accent", value=value, label=f"Accent: {value}"))
    for action in out:
        action.label = _label_for(action)
    return out, warnings


def _with_mechanical(actions: list[AICommandAction], local: AICommandResult) -> list[AICommandAction]:
    """Add the rule-based edits the model left out (order, hide, spacing, style)."""
    have = {a.kind for a in actions}
    for action in local.actions:
        if action.kind in MECHANICAL and action.kind not in have:
            actions.append(action)
            have.add(action.kind)
    return actions


def _groq_command(r: Resume, jd: str, command: str, design: DesignState, model: str, key: str) -> AICommandResult:
    from langchain_groq import ChatGroq
    from langchain_core.messages import HumanMessage, SystemMessage

    profile = ats.extract_jd_profile(jd) if jd.strip() else {"title": "", "required": [], "preferred": []}
    _, matched, missing, _ = ats.match_score(r, jd) if jd.strip() else (0, [], [], [])
    resume_text = ats.resume_text(r)

    def messages_for(level: int) -> list:
        scale = 1.0 if level == 0 else 0.5
        resume_chars = max(1200, int(COMMAND_RESUME_CHARS * scale))
        jd_chars = max(800, int(COMMAND_JD_CHARS * scale))
        context = (
            "CANDIDATE RESUME (visible content):\n" + clip(resume_text, resume_chars) + "\n\n"
            "ROLE INDEXES (for bullet actions):\n"
            + "\n".join(f"{i}: {e.role or 'role'} at {e.company or 'company'} — {len(e.bullets)} bullet(s)"
                        for i, e in enumerate(r.experience)) + "\n\n"
            "PROJECT INDEXES (for bullet actions on projects):\n"
            + "\n".join(f"{i}: {p.name or 'project'} — {len(p.bullets)} bullet(s)"
                        for i, p in enumerate(r.projects)) + "\n\n"
            "CURRENT DESIGN: order=" + ",".join(design.section_order)
            + " hidden=" + (",".join(design.hidden_sections) or "none")
            + " density=" + design.density + " font=" + design.font
            + " heading=" + design.heading + " accent=" + design.accent + "\n\n"
            "JOB TITLE: " + (profile["title"] or "not stated") + "\n"
            "MATCHED KEYWORDS: " + ", ".join(matched) + "\n"
            "MISSING KEYWORDS: " + ", ".join(missing) + "\n\n"
            "JOB DESCRIPTION:\n" + (clip(jd, jd_chars) or "none") + "\n\n"
            "COMMAND: " + command[:600]
        )
        return [SystemMessage(content=COMMAND_SYSTEM_PROMPT), HumanMessage(content=context)]

    def llm_for(level: int):
        return ChatGroq(
            model=model or DEFAULT_MODEL, api_key=key, temperature=0.2,
            max_tokens=1000 if level == 0 else 600,
        )

    out = invoke_with_retry(llm_for, messages_for)
    text = getattr(out, "content", "")
    if not isinstance(text, str):
        text = str(text)
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip()).strip()
    if not text.startswith("{"):
        m = re.search(r"\{[\s\S]*\}", text)
        text = m.group(0) if m else ""
    if not text:
        raise ValueError("empty command reply")
    data = json.loads(text)
    actions, warnings = _sanitize(data.get("actions") or [], r, design)
    actions = _with_mechanical(actions, _local_command(r, jd, command, design))
    # "Fill my page" always means tighter spacing, whatever the model picked.
    if _FILL_RE.search(command.lower()):
        for action in actions:
            if action.kind == "density":
                action.value = "compact"
                action.label = "Spacing: compact"
    reply = str(data.get("reply", "")).strip()[:600]
    if not reply:
        reply = f"Here are {len(actions)} edit(s). Check each one, then apply." if actions else "I need more detail to do that."
    return AICommandResult(reply=reply, actions=actions, mode="groq", warnings=warnings)


def run_command(
    resume: Resume,
    jd: str,
    command: str,
    design: DesignState,
    model: str,
    api_key: str | None,
) -> AICommandResult:
    key = api_key or os.getenv("GROQ_API_KEY", "")
    if not key:
        return _local_command(resume, jd, command, design)
    try:
        return _groq_command(resume, jd, command, design, model, key)
    except Exception as exc:  # network/quota/bad JSON — degrade, never crash
        result = _local_command(resume, jd, command, design)
        result.warnings.append(f"Groq call failed ({type(exc).__name__}); used the built-in command engine.")
        return result
