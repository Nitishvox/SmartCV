"use client";

import { ArrowRight, ArrowUp, Check, EyeOff, Loader2, Minimize2, Wand2, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AICommandAction, AICommandResult } from "@/lib/types";

type Chip = { label: string; kind: "ai" | "action"; icon: LucideIcon };

const CHIPS: Chip[] = [
  { label: "Fill my page", kind: "ai", icon: Wand2 },
  { label: "Write my summary", kind: "ai", icon: Wand2 },
  { label: "Add skills I already use", kind: "ai", icon: Wand2 },
  { label: "Make it one page", kind: "action", icon: Minimize2 },
  { label: "Move education up", kind: "action", icon: ArrowUp },
  { label: "Hide summary", kind: "action", icon: EyeOff },
];

function preview(action: AICommandAction): string {
  switch (action.kind) {
    case "summary":
    case "title":
      return action.text;
    case "contact":
      return `${action.field}: ${action.text}`;
    case "skills":
      return action.items.join(", ");
    case "bullet":
      return action.text;
    case "section_order":
    case "hidden_sections":
      return ""; // the label already says it
    default:
      return action.value;
  }
}

export function CommandBar({
  command,
  onCommandChange,
  busy,
  result,
  applied,
  hasKey,
  onRun,
  onApply,
  onApplyAll,
  onDismiss,
}: {
  command: string;
  onCommandChange: (value: string) => void;
  busy: boolean;
  result: AICommandResult | null;
  applied: number[];
  hasKey: boolean;
  onRun: () => void;
  onApply: (action: AICommandAction, index: number) => void;
  onApplyAll: () => void;
  onDismiss: () => void;
}) {
  const pending = result ? result.actions.filter((_, i) => !applied.includes(i)) : [];
  const hasInput = Boolean(command.trim());

  return (
    <div className="shrink-0 border-b border-line bg-paper-2/70 px-3 py-2">
      <div className="flex items-center gap-2">
        <Wand2 size={14} className="shrink-0 text-accent" aria-hidden />
        <input
          className="field-input h-8 flex-1 py-1 text-[12.5px]"
          value={command}
          onChange={(e) => onCommandChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onRun();
            }
          }}
          placeholder="Command the builder: fill my page, move education up, make it one page…"
          aria-label="AI command"
        />
        <button
          type="button"
          onClick={onRun}
          disabled={busy || !hasInput}
          aria-busy={busy}
          className={`btn shrink-0 gap-1.5 px-3.5 py-1.5 text-[12px] ${
            busy || hasInput ? "btn-primary" : "btn-ghost"
          }`}
          title={hasInput ? undefined : "Type a command first"}
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />}
          {busy ? "Working…" : "Run"}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {CHIPS.map(({ label, kind, icon: Icon }) => (
          <button
            key={label}
            type="button"
            onClick={() => onCommandChange(label)}
            disabled={busy}
            className={`chip inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[10.5px] font-medium disabled:opacity-50 ${
              kind === "ai" ? "chip-ai" : "border-line bg-white text-ink-soft"
            }`}
            title={kind === "ai" ? "AI command" : "Instant edit"}
          >
            <Icon size={11} className="shrink-0" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {result && (
        <div className="mt-2 max-h-[46vh] overflow-y-auto rounded-lg border border-line bg-white p-2.5">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 text-[12px] leading-snug text-ink">{result.reply}</p>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss command result"
              className="rounded-md p-0.5 text-ink-soft hover:bg-paper-2 hover:text-ink"
            >
              <X size={13} />
            </button>
          </div>

          <p className="mt-1 text-[10.5px] text-ink-soft">
            {result.mode === "groq"
              ? "AI command · Groq"
              : hasKey
                ? "Built-in command engine · Groq call failed, resume facts only"
                : "Built-in command engine · no key, resume facts only"}
          </p>

          {result.warnings.length > 0 && (
            <ul className="mt-1.5 space-y-0.5">
              {result.warnings.slice(0, 3).map((w) => (
                <li key={w} className="text-[10.5px] leading-snug text-warn">
                  {w}
                </li>
              ))}
            </ul>
          )}

          {result.actions.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {result.actions.map((action, index) => {
                const done = applied.includes(index);
                return (
                  <li
                    key={`${action.kind}-${index}`}
                    className={`rounded-md border px-2 py-1.5 ${
                      done ? "border-accent/40 bg-accent-soft/50" : "border-line bg-paper"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-semibold text-ink">{action.label}</p>
                        {preview(action) && (
                          <p className="mt-0.5 line-clamp-3 text-[11px] leading-snug text-ink-soft">
                            {preview(action)}
                          </p>
                        )}
                        {action.flagged && action.notes.length > 0 && (
                          <p className="mt-1 text-[10.5px] leading-snug text-warn">
                            Check this: {action.notes[0]}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onApply(action, index)}
                        disabled={done}
                        className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold ${
                          done
                            ? "text-accent"
                            : "border border-line bg-white text-ink hover:bg-paper-2"
                        }`}
                      >
                        {done ? (
                          <span className="flex items-center gap-1">
                            <Check size={12} /> Applied
                          </span>
                        ) : (
                          "Apply"
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {pending.length > 1 && (
            <button
              type="button"
              onClick={onApplyAll}
              className="btn btn-dark mt-2 w-full py-1.5 text-[12px]"
            >
              Apply all {pending.length} edits
            </button>
          )}
        </div>
      )}
    </div>
  );
}
