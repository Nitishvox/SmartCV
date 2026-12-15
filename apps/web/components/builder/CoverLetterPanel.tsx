"use client";

import { Check, Copy, Download, Loader2, Mail, ShieldAlert } from "lucide-react";
import { useState } from "react";
import type { CoverLetterResult } from "@/lib/types";

export function CoverLetterPanel({
  hasJd,
  busy,
  result,
  onGenerate,
  onTextChange,
  onDownload,
}: {
  hasJd: boolean;
  busy: boolean;
  result: CoverLetterResult | null;
  onGenerate: () => void;
  onTextChange: (text: string) => void;
  onDownload: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!result?.text) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-ink p-4 text-white">
        <p className="flex items-center gap-2 text-[13.5px] font-bold">
          <Mail size={16} className="text-accent-line" /> Grounded cover letter
        </p>
        <p className="mt-1 text-[12px] leading-snug text-white/70">
          Built from your resume and this posting. The writer may reuse your own facts and matched
          skills — it may not invent employers, metrics or stories.
        </p>
      </div>

      {!hasJd && (
        <p className="rounded-lg border border-dashed border-line bg-paper p-3 text-[12px] leading-snug text-ink-soft">
          Paste a job description in Tailor first. The letter needs a target role.
        </p>
      )}

      <button
        type="button"
        onClick={onGenerate}
        disabled={busy || !hasJd}
        className="btn btn-primary w-full py-3 text-[13.5px]"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
        {busy ? "Writing…" : result ? "Write a new draft" : "Write cover letter"}
      </button>

      {result && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-accent">
              {result.mode === "groq" ? "AI draft" : "Local template"}
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={copy} className="btn btn-ghost px-2.5 py-1.5 text-[12px]">
                {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
              </button>
              <button type="button" onClick={onDownload} className="btn btn-ghost px-2.5 py-1.5 text-[12px]">
                <Download size={13} /> .txt
              </button>
            </div>
          </div>

          {result.warnings.map((warning) => (
            <p
              key={warning}
              className="flex gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[12px] leading-snug text-warn"
            >
              <ShieldAlert size={14} className="mt-0.5 shrink-0" />
              {warning}
            </p>
          ))}

          <textarea
            rows={16}
            aria-label="Cover letter"
            className="field-input font-serif text-[13px] leading-relaxed"
            value={result.text}
            onChange={(e) => onTextChange(e.target.value)}
          />
          <p className="text-[11px] leading-snug text-ink-soft">
            Edit the draft freely. Check every claim against your real experience before you send it.
          </p>
        </div>
      )}
    </div>
  );
}
