"use client";

import { FileSearch, FlaskConical, Loader2, Sparkles } from "lucide-react";
import { ScorePanel } from "@/components/ScorePanel";
import type { ScoreBreakdown } from "@/lib/types";

function Chips({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "neutral" | "good" | "warn";
}) {
  const cls =
    tone === "good"
      ? "bg-accent-soft text-accent"
      : tone === "warn"
        ? "bg-warn-soft text-warn"
        : "bg-paper-2 text-ink-soft";
  return (
    <div className="mt-3">
      <p className="text-[10.5px] font-bold uppercase tracking-wide text-ink-soft">{title}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {items.map((item) => (
          <span key={item} className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium ${cls}`}>
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ScoresPanel({
  format,
  formatBreakdown,
  match,
  matchBreakdown,
  hasJd,
  busy,
  jd,
  onJdChange,
  onLoadSampleJd,
  onRunAts,
  jdTitle,
  jdSeniority,
  jdYears,
  jdRequired,
  jdPreferred,
  matched,
  missing,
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
  jd: string;
  onJdChange: (value: string) => void;
  onLoadSampleJd: () => void;
  onRunAts: () => void;
  jdTitle: string;
  jdSeniority: string;
  jdYears: number | null;
  jdRequired: string[];
  jdPreferred: string[];
  matched: string[];
  missing: string[];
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

      <div className="card p-4">
        <p className="flex items-center gap-2 text-[13px] font-bold text-ink">
          <FlaskConical size={15} className="text-accent" /> Job description paste test
        </p>
        <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
          Paste the full posting. SmartCV reads the job title, seniority, years and skills, then
          scores your resume against it. This is the same job description the Tailor tab uses.
        </p>
        <label className="field-label mt-3" htmlFor="scores-jd">
          Job description
        </label>
        <textarea
          id="scores-jd"
          rows={7}
          className="field-input"
          value={jd}
          onChange={(e) => onJdChange(e.target.value)}
          placeholder="Paste the full job description here…"
        />
        <div className="mt-1.5 flex items-center justify-between">
          <button type="button" onClick={onLoadSampleJd} className="btn-quiet text-[12px]">
            Load sample JD
          </button>
          <span className="text-[11px] text-ink-soft">{jd.length} characters</span>
        </div>
        <button
          type="button"
          onClick={onRunAts}
          disabled={busy || !jd.trim()}
          className={`btn btn-primary mt-2 w-full py-2.5 text-[13px] ${jd.trim() && !busy ? "btn-ready" : ""}`}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          {busy ? "Checking your resume…" : "Test ATS match"}
        </button>
        {!hasJd && (
          <p className="mt-2 text-[11px] leading-snug text-ink-soft">
            No job description yet. The Job Match Score stays hidden until you paste one.
          </p>
        )}
      </div>

      {hasJd && match !== null && (
        <div className="card p-4">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-ink-soft">
            Read from the posting
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
            {jdTitle && (
              <span className="rounded-full bg-ink px-2 py-0.5 font-semibold text-white">{jdTitle}</span>
            )}
            {jdSeniority && (
              <span className="rounded-full border border-line bg-paper px-2 py-0.5 text-ink-soft">
                {jdSeniority} level
              </span>
            )}
            {jdYears !== null && (
              <span className="rounded-full border border-line bg-paper px-2 py-0.5 text-ink-soft">
                {jdYears}+ years asked
              </span>
            )}
          </div>

          {jdRequired.length > 0 && <Chips title={`Required skills (${jdRequired.length})`} items={jdRequired} tone="neutral" />}
          {jdPreferred.length > 0 && (
            <Chips title={`Nice-to-have skills (${jdPreferred.length})`} items={jdPreferred} tone="neutral" />
          )}
          {matched.length > 0 && <Chips title={`Found on your resume (${matched.length})`} items={matched} tone="good" />}
          {missing.length > 0 && <Chips title={`Missing from your resume (${missing.length})`} items={missing} tone="warn" />}

          {missing.length > 0 && (
            <p className="mt-3 text-[10.5px] leading-snug text-ink-soft">
              Add a missing keyword only if you truly have that skill. Tailoring rewrites your own
              bullets; it does not invent experience.
            </p>
          )}
        </div>
      )}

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
