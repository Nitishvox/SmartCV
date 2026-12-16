"use client";

import { useState } from "react";
import { ArrowRight, Check, FileText, Loader2, ShieldAlert, Upload, Wand2, X } from "lucide-react";

export function ImportPanel({
  busy,
  text,
  onTextChange,
  onImport,
  onPdf,
  onClearText,
  note,
  warnings,
  onReview,
  apiOnline,
}: {
  busy: boolean;
  text: string;
  onTextChange: (value: string) => void;
  onImport: () => void;
  onPdf: (file: File) => void;
  onClearText: () => void;
  note: string;
  warnings: string[];
  onReview: () => void;
  apiOnline: boolean | null;
}) {
  const [dragging, setDragging] = useState(false);
  const offline = apiOnline === false;

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-ink p-4 text-white">
        <p className="flex items-center gap-2 text-[13.5px] font-bold">
          <FileText size={16} className="text-accent-line" /> Bring your existing resume
        </p>
        <p className="mt-1 text-[12px] leading-snug text-white/70">
          Add a PDF or paste the text. The importer fills your
          resume in a clean, standard format. Facts only — nothing is invented.
        </p>
        <ol className="mt-3 space-y-1 text-[11px] text-white/60">
          <li>1. Add a PDF or paste your text.</li>
          <li>2. Import into the builder.</li>
          <li>3. Review every field in Content.</li>
        </ol>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onPdf(file);
        }}
        className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          dragging ? "border-accent bg-accent-soft" : "border-line bg-paper"
        }`}
      >
        <Upload size={20} className="mx-auto text-accent" />
        <p className="mt-2 text-[13px] font-semibold text-ink">Drop a PDF here</p>
        <p className="mt-0.5 text-[11.5px] text-ink-soft">or choose a file</p>
        <label className="btn btn-primary mt-3 cursor-pointer px-4 py-2 text-[12.5px]">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
          Choose PDF
          <input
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
        <p className="mt-2 text-[10.5px] text-ink-soft">
          The PDF is read by your local API. Nothing is stored.
        </p>
      </div>

      <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wider text-ink-soft">
        <span className="h-px flex-1 bg-line" /> or paste the text <span className="h-px flex-1 bg-line" />
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="field-label" htmlFor="resume-text">
            Resume text
          </label>
          {text && (
            <button
              type="button"
              onClick={onClearText}
              className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-ink-soft hover:text-danger"
            >
              <X size={12} /> Clear
            </button>
          )}
        </div>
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
        <div className="mt-1 flex justify-between text-[11px] text-ink-soft">
          <span>{text.length} characters</span>
          <span>{note ? "Imported" : text.trim() ? "Ready to import" : "Add a PDF or paste text"}</span>
        </div>
      </div>

      {note && (
        <div className="rounded-xl border border-accent-line bg-accent-soft p-3">
          <p className="flex gap-2 text-[12.5px] font-semibold leading-snug text-accent">
            <Check size={14} className="mt-0.5 shrink-0" />
            {note}
          </p>
          {warnings.map((warning) => (
            <p key={warning} className="mt-1.5 flex gap-2 text-[11.5px] leading-snug text-warn">
              <ShieldAlert size={13} className="mt-0.5 shrink-0" />
              {warning}
            </p>
          ))}
          <button
            type="button"
            onClick={onReview}
            className="btn btn-primary mt-3 px-3 py-2 text-[12px]"
          >
            Review in Content <ArrowRight size={13} />
          </button>
        </div>
      )}

      {!note && warnings.length > 0 && (
        <div className="space-y-1.5">
          {warnings.map((warning) => (
            <p
              key={warning}
              className="flex gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[11.5px] leading-snug text-warn"
            >
              <ShieldAlert size={13} className="mt-0.5 shrink-0" />
              {warning}
            </p>
          ))}
        </div>
      )}

      {offline && (
        <p className="rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[11.5px] leading-snug text-warn">
          The Python API is offline. Start it to read PDFs and import text.
        </p>
      )}

      <button
        type="button"
        onClick={onImport}
        disabled={busy || !text.trim()}
        className="btn btn-primary w-full py-3 text-[13.5px]"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
        {busy ? "Reading your resume…" : "Import into builder"}
      </button>
    </div>
  );
}
