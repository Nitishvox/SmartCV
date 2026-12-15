"use client";

import { Check, ShieldAlert, Sparkles, X } from "lucide-react";
import type { BulletSuggestion } from "@/lib/types";

/** Inline Before → After diff. AI edits are reviewed per bullet, never blind-applied. */
export function SuggestionCard({
  s,
  onAccept,
  onReject,
}: {
  s: BulletSuggestion;
  onAccept: () => void;
  onReject: () => void;
}) {
  const flagged = s.safety === "flagged";
  return (
    <div className={`rounded-xl border p-3 ${flagged ? "border-warn-line bg-warn-soft" : "border-accent-line bg-accent-soft/60"}`}>
      <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide">
        <Sparkles size={12} className={flagged ? "text-warn" : "text-accent"} />
        <span className={flagged ? "text-warn" : "text-accent"}>AI suggestion</span>
        {flagged && (
          <span className="ml-auto flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[9.5px] text-warn">
            <ShieldAlert size={11} /> Check before applying
          </span>
        )}
      </div>

      <p className="mt-2 text-[9.5px] font-bold uppercase tracking-wider text-ink-soft">Current</p>
      <p className="text-[12px] leading-snug text-ink-soft line-through decoration-1">{s.original}</p>

      <p className="mt-2 text-[9.5px] font-bold uppercase tracking-wider text-ink-soft">Suggested</p>
      <p className="text-[12.5px] font-medium leading-snug text-ink">{s.suggested}</p>

      {s.reason && <p className="mt-1.5 text-[11px] leading-snug text-ink-soft">{s.reason}</p>}
      {s.keywords.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {s.keywords.map((k) => (
            <span key={k} className="rounded bg-white/70 px-1.5 py-0.5 text-[10px] text-accent">
              {k}
            </span>
          ))}
        </div>
      )}
      {s.safety_notes.map((n) => (
        <p key={n} className="mt-1.5 text-[11px] leading-snug text-warn">
          {n}
        </p>
      ))}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onAccept}
          className="btn btn-primary px-3 py-1.5 text-[12px]"
        >
          <Check size={13} /> Accept
        </button>
        <button
          type="button"
          onClick={onReject}
          className="btn btn-ghost px-3 py-1.5 text-[12px]"
        >
          <X size={13} /> Reject
        </button>
      </div>
    </div>
  );
}
