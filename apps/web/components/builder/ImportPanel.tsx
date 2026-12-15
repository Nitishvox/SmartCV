"use client";

import { Check, FileText, Loader2, Sparkles } from "lucide-react";

export function ImportPanel({
  busy,
  text,
  onTextChange,
  onImport,
  onPdf,
  note,
}: {
  busy: boolean;
  text: string;
  onTextChange: (value: string) => void;
  onImport: () => void;
  onPdf: (file: File) => void;
  note: string;
}) {
  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-ink p-4 text-white">
        <p className="flex items-center gap-2 text-[13.5px] font-bold">
          <FileText size={16} className="text-accent-line" /> Bring your existing resume
        </p>
        <p className="mt-1 text-[12px] leading-snug text-white/70">
          Upload a PDF or paste the text. The agent structures it into name, skills, experience and
          education. Missing fields stay empty — nothing is invented.
        </p>
      </div>

      <div>
        <label className="field-label" htmlFor="resume-pdf">
          Option 1 — Upload a PDF
        </label>
        <label className="btn btn-primary cursor-pointer px-4 py-2.5 text-[13px]">
          {busy ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
          Choose PDF file
          <input
            id="resume-pdf"
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onPdf(file);
              e.currentTarget.value = "";
            }}
          />
        </label>
      </div>

      <div>
        <label className="field-label" htmlFor="resume-text">
          Option 2 — Paste your resume text
        </label>
        <textarea
          id="resume-text"
          rows={12}
          className="field-input"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder={
            "Paste your resume here…\n\nJane Cooper\nProduct Designer\njane@email.com · (555) 010-1234\n\nExperience\nDesigner at Studio North (2021–Present)\n• Built design system…"
          }
        />
        <p className="mt-1 text-[11px] text-ink-soft">{text.length} characters</p>
      </div>

      <button
        type="button"
        onClick={onImport}
        disabled={busy}
        className="btn btn-primary w-full py-3 text-[13.5px]"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
        {busy ? "Structuring your resume…" : "Import into builder"}
      </button>

      {note && (
        <p className="flex gap-2 rounded-lg border border-accent-line bg-accent-soft px-3 py-2 text-[12.5px] text-accent">
          <Check size={14} className="mt-0.5 shrink-0" />
          {note}
        </p>
      )}

      <p className="text-[11.5px] leading-snug text-ink-soft">
        Prefer to start clean? The Content tab already has a sample you can overwrite field by field.
      </p>
    </div>
  );
}
