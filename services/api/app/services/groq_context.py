"""Context budgeting helpers for Groq.

Groq models can have small context windows or tight rate limits. Every prompt
is built from clipped resume/JD text and a bounded chat history. If Groq
rejects a prompt because it is too large, the caller retries once with half
the context.
"""
from __future__ import annotations

from ..models import AIBuilderMessage

# Character budgets (roughly 4 characters per token).
CHAT_RESUME_CHARS = 5500
CHAT_JD_CHARS = 2500
CHAT_HISTORY_CHARS = 5000
CHAT_MAX_MESSAGES = 8
CHAT_MESSAGE_CHARS = 1200

COMMAND_RESUME_CHARS = 5000
COMMAND_JD_CHARS = 2500


def clip(text: str, limit: int) -> str:
    text = text or ""
    if len(text) <= limit:
        return text
    if limit <= 1:
        return text[:limit]
    return text[: limit - 1].rstrip() + "…"


def compact_messages(
    messages: list[AIBuilderMessage],
    max_messages: int = CHAT_MAX_MESSAGES,
    per_message: int = CHAT_MESSAGE_CHARS,
    total_chars: int = CHAT_HISTORY_CHARS,
) -> list[AIBuilderMessage]:
    """Keep the newest messages that fit in the character budget."""
    kept: list[AIBuilderMessage] = []
    used = 0
    for message in reversed(messages[-max_messages:]):
        content = clip(message.content.strip(), per_message)
        if not content:
            continue
        remaining = total_chars - used
        if remaining < 80:
            break
        if len(content) > remaining:
            content = clip(content, remaining)
        kept.append(AIBuilderMessage(role=message.role, content=content))
        used += len(content)
    return list(reversed(kept))


def is_context_error(exc: Exception) -> bool:
    text = str(exc).lower()
    return any(
        token in text
        for token in (
            "context", "token", "too long", "too large", "maximum",
            "413", "429", "rate limit", "rate_limit", "tpm", "request too large",
        )
    )


def invoke_with_retry(llm_factory, messages_factory, attempts: int = 2):
    """Call Groq. Retry once with a smaller prompt on context/rate errors."""
    last_exc: Exception | None = None
    for level in range(attempts):
        try:
            return llm_factory(level).invoke(messages_factory(level))
        except Exception as exc:  # noqa: BLE001 - re-raised below
            last_exc = exc
            if level == attempts - 1 or not is_context_error(exc):
                raise
    raise last_exc if last_exc else RuntimeError("Groq call failed")
