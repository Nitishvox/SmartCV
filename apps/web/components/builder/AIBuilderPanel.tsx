"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Check, Loader2, MessageSquarePlus, Send, Trash2, User, X } from "lucide-react";
import type { AIBuilderMessage, AICommandAction } from "@/lib/types";

const STARTER =
  "Review my resume against this job description. Ask me questions about the work I did, the results I got, and the links I should add. Then give me draft descriptions.";

const PROMPT_CHIPS = [
  "I have more work experience to add",
  "Help me add links to my resume",
  "Give me stronger descriptions for my roles",
  "Make it fit one page and compact the Overleaf code",
  "Which missing skills should I ask about?",
];

function actionPreview(action: AICommandAction): string {
  switch (action.kind) {
    case "summary":
    case "title":
    case "bullet":
      return action.text;
    case "contact":
      return `${action.field}: ${action.text}`;
    case "skills":
      return action.items.join(", ");
    case "section_order":
    case "hidden_sections":
      return "";
    default:
      return action.value;
  }
}

export function AIBuilderPanel({
  messages,
  busy,
  hasJd,
  hasKey,
  onSend,
  onClear,
  onGoToJd,
  onApplyActions,
  onRejectActions,
}: {
  messages: AIBuilderMessage[];
  busy: boolean;
  hasJd: boolean;
  hasKey: boolean;
  onSend: (text: string) => void;
  onClear: () => void;
  onGoToJd: () => void;
  onApplyActions: (index: number) => void;
  onRejectActions: (index: number) => void;
}) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, busy]);

  function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    onSend(trimmed);
    setInput("");
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-ink p-4 text-white">
        <p className="flex items-center gap-2 text-[13.5px] font-bold">
          <Bot size={16} className="text-accent-line" /> AI Builder — ask, answer, get edits
        </p>
        <p className="mt-1 text-[12px] leading-snug text-white/70">
          The agent reads your resume and the job description. It asks what work you have done,
          drafts descriptions from your answers, and can change the builder for you: one-page fit,
          compact Overleaf code, section order, spacing and more.
        </p>
        <p className="mt-2 text-[11px] text-white/55">
          {hasKey
            ? "Groq key set — full AI chat."
            : "No Groq key — the built-in coach asks the same questions and drafts from your own words."}
        </p>
      </div>

      {!hasJd && (
        <div className="rounded-xl border border-warn-line bg-warn-soft p-3">
          <p className="text-[12px] leading-snug text-warn">
            Paste a job description first. The AI Builder starts from a target job.
          </p>
          <button type="button" onClick={onGoToJd} className="btn btn-dark mt-2 px-3 py-2 text-[12px]">
            Go to Tailor and paste the JD
          </button>
        </div>
      )}

      {messages.length === 0 ? (
        <div className="card p-4">
          <p className="text-[12.5px] font-semibold text-ink">Start the review</p>
          <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
            The agent will list the missing job keywords, ask about the work behind them, and ask
            for links such as LinkedIn, GitHub or a portfolio. Answer in your own words; it turns
            your answers into resume descriptions. You can also ask it to make edits; it asks yes
            or no before anything changes.
          </p>
          <button
            type="button"
            onClick={() => submit(STARTER)}
            disabled={busy || !hasJd}
            className="btn btn-primary mt-3 w-full py-2.5 text-[13px]"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <MessageSquarePlus size={15} />}
            {busy ? "Reading your resume…" : "Ask AI to review my resume"}
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex gap-2 ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {message.role === "assistant" && (
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                  <Bot size={13} />
                </span>
              )}
              <div className="min-w-0 max-w-[88%] space-y-1.5">
                <div
                  className={`whitespace-pre-wrap rounded-xl px-3 py-2 text-[12px] leading-relaxed ${
                    message.role === "user"
                      ? "bg-ink text-white"
                      : "border border-line bg-paper text-ink"
                  }`}
                >
                  {message.content}
                </div>
                {message.role === "assistant" && message.actions && message.actions.length > 0 && (
                  <div className="rounded-xl border border-line bg-white p-2">
                    <ul className="space-y-1">
                      {message.actions.map((action, actionIndex) => {
                        const detail = actionPreview(action);
                        return (
                          <li
                            key={`${action.kind}-${actionIndex}`}
                            className="rounded-md border border-line bg-paper px-2 py-1.5"
                          >
                            <p className="text-[11.5px] font-semibold text-ink">{action.label}</p>
                            {detail && (
                              <p className="mt-0.5 line-clamp-3 text-[11px] leading-snug text-ink-soft">
                                {detail}
                              </p>
                            )}
                            {action.flagged && action.notes.length > 0 && (
                              <p className="mt-1 text-[10.5px] leading-snug text-warn">
                                Check this: {action.notes[0]}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {message.decided ? (
                      <p
                        className={`mt-2 text-[11px] font-semibold ${
                          message.decided === "accepted" ? "text-accent" : "text-ink-soft"
                        }`}
                      >
                        {message.decided === "accepted"
                          ? "Applied to your resume"
                          : "Skipped — nothing changed"}
                      </p>
                    ) : (
                      <div className="mt-2 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => onApplyActions(index)}
                          disabled={busy}
                          className="btn btn-primary flex-1 py-1.5 text-[12px]"
                        >
                          <Check size={13} /> Yes, apply {message.actions.length}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectActions(index)}
                          disabled={busy}
                          className="btn btn-ghost px-3 py-1.5 text-[12px]"
                        >
                          <X size={13} /> No, skip
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {message.role === "user" && (
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper-2 text-ink-soft">
                  <User size={13} />
                </span>
              )}
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-2 text-[11.5px] text-ink-soft">
              <Loader2 size={13} className="animate-spin" /> AI Builder is answering…
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      )}

      <div className="card p-3">
        <div className="mb-2 flex flex-wrap gap-1">
          {PROMPT_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setInput(chip)}
              disabled={!hasJd || busy}
              className="rounded-full border border-line bg-paper px-2.5 py-1 text-[10.5px] font-medium text-ink-soft hover:bg-paper-2 disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>
        <label className="field-label" htmlFor="ai-builder-input">
          Your answer or question
        </label>
        <textarea
          id="ai-builder-input"
          rows={3}
          className="field-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit(input);
            }
          }}
          placeholder="Example: Make it one page. Or: I built an internal dashboard with React that cut weekly reporting time by 3 hours. My GitHub is github.com/me."
        />
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => submit(input)}
            disabled={busy || !input.trim() || !hasJd}
            className="btn btn-primary flex-1 py-2.5 text-[13px]"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={14} />}
            Send
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              disabled={busy}
              className="btn btn-ghost px-3 py-2.5 text-[12px]"
              title="Clear chat"
            >
              <Trash2 size={14} /> Clear
            </button>
          )}
        </div>
      </div>

      <p className="text-[10.5px] leading-snug text-ink-soft">
        The agent never invents metrics, tools or links. Every description comes from your resume
        or from what you tell it. Proposed edits wait for your yes; nothing changes before that.
        Review every field before you export.
      </p>
    </div>
  );
}
