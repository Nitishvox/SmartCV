"""AI Builder chat coach — asks about work done, links, and drafts descriptions.

Groq path: multi-turn chat with system rules that forbid invented facts.
Local fallback: deterministic questions from the JD gap + drafts built only
from the candidate's own words.
"""
from __future__ import annotations
import os
import re

from ..models import AIBuilderMessage, AIBuilderResult, DEFAULT_MODEL, Resume
from . import ats

SYSTEM_PROMPT = """You are SmartCV's AI resume builder coach. You help one candidate improve one resume for one job.
Hard rules:
1. Use only facts from the candidate's resume and from what the candidate tells you in this chat. Never invent employers, metrics, dates, tools, skills or links.
2. Ask short, specific follow-up questions about the work the candidate actually did: tools used, what changed, numbers or results, team size, and links (LinkedIn, GitHub, portfolio, live project). Ask 2-3 questions at a time. In your first reply, always ask for links if the resume does not show them.
3. When the candidate gives details, write 1-3 resume bullet descriptions from those details. Use strong past-tense verbs, no first person, and no numbers, tools, results, benefits or outcomes the candidate did not mention. Keep the candidate's own facts; do not add a reason or effect they did not state.
4. If a job skill is missing from the resume, ask whether the candidate has used it. Never claim it for them.
5. Keep each answer under 180 words. Plain text only: no markdown headings, no tables.
6. Never say you changed, added, saved or updated the resume. You only suggest text; the candidate applies it in the builder.
Reply with your message to the candidate only."""

_STARTER_PHRASES = (
    "review my resume", "start the review", "ask me questions", "what should i improve",
    "help me improve", "next steps", "get started",
)
_LINK_RE = re.compile(r"(?i)(https?://[^\s,]+|linkedin\.com/[^\s,]+|github\.com/[^\s,]+)")


def _local_questions(resume: Resume, jd: str) -> tuple[list[str], list[str]]:
    profile = ats.extract_jd_profile(jd)
    _, _, missing, _ = ats.match_score(resume, jd)
    questions: list[str] = []
    for skill in profile["required"]:
        if skill in missing:
            questions.append(
                f"Have you used {skill} on a real project? If yes, tell me what you did with it and what changed."
            )
        if len(questions) >= 2:
            break
    for skill in profile["preferred"]:
        if skill in missing and len(questions) < 3:
            questions.append(f"Nice-to-have skill: {skill}. Have you worked with it? Tell me the task if yes.")
    questions.append(
        "Pick your two strongest projects. What did you build, and what changed because of it "
        "(time saved, users helped, errors reduced)?"
    )
    if not (resume.linkedin or "").strip():
        questions.append(
            "Which links should show in the header? Share your LinkedIn URL, plus a GitHub or portfolio link if you have one."
        )
    else:
        questions.append("Do you have a GitHub, portfolio or live project link to add next to your LinkedIn?")
    return questions[:5], missing


def _draft_bullets(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text.strip())
    drafts: list[str] = []
    for part in parts:
        part = part.strip(" -•\t")
        if len(part) < 12:
            continue
        part = re.sub(r"(?i)^(?:i|we)\s+(?:have\s+|was\s+)?", "", part).strip()
        part = re.sub(r"(?i)^(?:my team and i|my team)\s+", "", part).strip()
        if not part:
            continue
        drafts.append(part[:1].upper() + part[1:])
        if len(drafts) >= 3:
            break
    return drafts


def _looks_like_starter(text: str) -> bool:
    low = text.strip().lower()
    if len(low) < 25:
        return True
    return any(low.startswith(p) for p in _STARTER_PHRASES)


def _local_reply(resume: Resume, jd: str, messages: list[AIBuilderMessage]) -> AIBuilderResult:
    questions, missing = _local_questions(resume, jd)
    title, _ = ats.extract_jd_skills(jd)
    user_messages = [m for m in messages if m.role == "user" and m.content.strip()]
    last_user = user_messages[-1].content.strip() if user_messages else ""
    prior_assistant = any(m.role == "assistant" for m in messages)

    lines: list[str] = []
    warnings = ["No Groq key — used the built-in coach (questions + drafts from your own words)."]

    if prior_assistant and last_user and not _looks_like_starter(last_user):
        drafts = _draft_bullets(last_user)
        if drafts:
            lines.append("Here are draft descriptions from your own words. Check every detail:")
            lines.append("")
            lines += [f"- {d}" for d in drafts]
            lines.append("")
        else:
            lines.append(
                "Thanks. Give me one or two sentences about what you built and what changed, "
                "and I will turn them into a bullet."
            )
            lines.append("")
        links = [link.rstrip(".,;:") for link in _LINK_RE.findall(last_user)]
        if links:
            lines.append(
                "Links noted: " + ", ".join(links[:3]) + ". Add them in Content -> LinkedIn "
                "(put your portfolio or GitHub link in the same field if you want it in the header)."
            )
            lines.append("")
        lines.append("A few more questions to sharpen it:")
    else:
        if title:
            lines.append(f"I read your resume against “{title}”. Here is where to start:")
        else:
            lines.append("I read your resume against this job. Here is where to start:")
        lines.append("")
        if missing:
            lines.append("Missing keywords from the posting: " + ", ".join(missing[:6]) + ".")
            lines.append("Tell me if you truly used any of them and what you did. Do not add a skill you do not have.")
        else:
            lines.append("Your resume already covers the job keywords. Now add proof: results, scope and links.")
        lines.append("")
        lines.append("Questions for you:")
    lines += [f"{i + 1}. {q}" for i, q in enumerate(questions)]
    return AIBuilderResult(
        reply="\n".join(lines).strip(),
        questions=questions,
        mode="local-fallback",
        warnings=warnings,
    )


def _groq_reply(resume: Resume, jd: str, messages: list[AIBuilderMessage], model: str, key: str) -> AIBuilderResult:
    from langchain_groq import ChatGroq
    from langchain_core.messages import AIMessage, HumanMessage, SystemMessage

    profile = ats.extract_jd_profile(jd)
    _, matched, missing, _ = ats.match_score(resume, jd)
    context = (
        "CANDIDATE RESUME (visible content):\n" + ats.resume_text(resume)[:8000] + "\n\n"
        "JOB TITLE: " + (profile["title"] or "not stated") + "\n"
        "REQUIRED SKILLS: " + ", ".join(profile["required"]) + "\n"
        "PREFERRED SKILLS: " + ", ".join(profile["preferred"]) + "\n"
        "MATCHED KEYWORDS: " + ", ".join(matched) + "\n"
        "MISSING KEYWORDS: " + ", ".join(missing) + "\n\n"
        "JOB DESCRIPTION:\n" + jd[:5000] + "\n\n"
        "LINKEDIN ON RESUME: " + (resume.linkedin or "none") + "\n"
        "LINKS TO ASK ABOUT: LinkedIn, GitHub, portfolio, live project."
    )
    llm = ChatGroq(model=model or DEFAULT_MODEL, api_key=key, temperature=0.3, max_tokens=900)
    chat: list = [SystemMessage(content=SYSTEM_PROMPT), HumanMessage(content=context)]
    for m in messages[-12:]:
        if m.role == "assistant":
            chat.append(AIMessage(content=m.content[:4000]))
        elif m.role == "user":
            chat.append(HumanMessage(content=m.content[:4000]))
    if not any(m.role == "user" for m in messages[-12:]):
        chat.append(HumanMessage(content="Start the review: ask me questions about my work, results and links."))
    out = llm.invoke(chat)
    text = getattr(out, "content", "")
    if not isinstance(text, str):
        text = str(text)
    text = re.sub(r"^```(?:text)?\s*|\s*```$", "", text.strip()).strip()
    if len(text) < 20:
        raise ValueError("empty reply")
    questions = [line.strip() for line in text.splitlines() if line.strip().endswith("?")]
    return AIBuilderResult(reply=text, questions=questions[:6], mode="groq")


def chat_with_builder(
    resume: Resume,
    jd: str,
    messages: list[AIBuilderMessage],
    model: str,
    api_key: str | None,
) -> AIBuilderResult:
    key = api_key or os.getenv("GROQ_API_KEY", "")
    if not key:
        return _local_reply(resume, jd, messages)
    try:
        return _groq_reply(resume, jd, messages, model, key)
    except Exception as exc:  # network/quota — degrade gracefully, never crash
        result = _local_reply(resume, jd, messages)
        result.warnings.append(f"Groq call failed ({type(exc).__name__}); used the built-in coach.")
        return result
