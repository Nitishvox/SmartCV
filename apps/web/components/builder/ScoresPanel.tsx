"use client";

import { FileSearch, Loader2, Sparkles } from "lucide-react";
import { ScorePanel } from "@/components/ScorePanel";
import type { ScoreBreakdown } from "@/lib/types";

export function ScoresPanel({
  format,
  formatBreakdown,
  match,
  matchBreakdown,
  hasJd,
  busy,
  onRecalculate,
  xray,
  onUploadPdf,
  parsingPdf,
}: {
  format: number;
  formatBreakdown: ScoreBreakdown[];
  match: number | null;
  matchBreakdown: ScoreBreakdown[];
  hasJd: boolean;
  busy: boolean;
  onRecalculate: () => void;
  xray: { text: string; pages: number } | null;
  onUploadPdf: (file: File) => void;
  parsingPdf: boolean;
}) {
  return (
    <div className="space-y-4">
      <ScorePanel
        format={format}
        formatBreakdown={formatBreakdown}
        match={match}
        matchBreakdown={matchBreakdown}
        hasJd={hasJd}
      />

      <button
        type="button"
        onClick={onRecalculate}
        disabled={busy}
        className="btn btn-dark w-full py-2.5 text-[13px]"
      >
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
        Recalculate scores
      </button>

      <div className="card border-dashed p-4">
        <p className="flex items-center gap-2 text-[13px] font-bold text-ink">
          <FileSearch size={15} className="text-accent" /> Parser X-Ray
        </p>
        <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
          Upload a PDF export to see the exact text an ATS extracts — reading order, headings and all.
          No fake percentages.
        </p>
        <label className="btn btn-primary mt-3 cursor-pointer px-3 py-2 text-[12.5px]">
          {parsingPdf ? <Loader2 size={14} className="animate-spin" /> : <FileSearch size={14} />}
          Upload PDF
          <input
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadPdf(file);
              e.currentTarget.value = "";
            }}
          />
        </label>
        {xray && (
          <>
            <p className="mt-3 text-[10.5px] font-semibold uppercase tracking-wide text-ink-soft">
              Extracted text · {xray.pages} page{xray.pages === 1 ? "" : "s"}
            </p>
            <pre className="mt-1.5 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-paper p-3 text-[11px] leading-relaxed text-ink">
              {xray.text}
            </pre>
          </>
        )}
      </div>
    </div>
  );
}
