"use client";

import { useState } from "react";
import { Check, Copy, Download, ExternalLink, FileCode2, Loader2, RefreshCw, ShieldAlert } from "lucide-react";

export function OverleafPanel({
  tex,
  filename,
  busy,
  warnings,
  apiOnline,
  onRefresh,
  onDownload,
}: {
  tex: string;
  filename: string;
  busy: boolean;
  warnings: string[];
  apiOnline: boolean | null;
  onRefresh: () => void;
  onDownload: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copySource() {
    if (!tex) return;
    try {
      await navigator.clipboard.writeText(tex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked — download still works */
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-ink p-4 text-white">
        <p className="flex items-center gap-2 text-[13.5px] font-bold">
          <FileCode2 size={16} className="text-accent-line" /> Overleaf-ready LaTeX
        </p>
        <p className="mt-1 text-[12px] leading-snug text-white/70">
          Your resume as a compilable .tex file in the classic single-column Overleaf layout.
          Hidden bullets stay out, the same as the preview.
        </p>
        <ol className="mt-3 list-decimal space-y-1 pl-4 text-[11px] text-white/60">
          <li>Download the .tex file or copy the source.</li>
          <li>In Overleaf choose New Project → Upload Project.</li>
          <li>Compile with pdfLaTeX. Edit the .tex there as you like.</li>
        </ol>
      </div>

      {apiOnline === false && (
        <p className="rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[11.5px] leading-snug text-warn">
          The Python API is offline. Start it to generate the .tex file.
        </p>
      )}

      {warnings.map((warning) => (
        <p
          key={warning}
          className="flex gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[11.5px] leading-snug text-warn"
        >
          <ShieldAlert size={13} className="mt-0.5 shrink-0" />
          {warning}
        </p>
      ))}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onDownload}
          disabled={!tex}
          className="btn btn-primary py-2.5 text-[12.5px]"
        >
          <Download size={14} /> Download .tex
        </button>
        <button
          type="button"
          onClick={() => void copySource()}
          disabled={!tex}
          className="btn btn-ghost py-2.5 text-[12.5px]"
        >
          {copied ? <Check size={14} className="text-accent" /> : <Copy size={14} />}
          {copied ? "Copied" : "Copy source"}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <a
          href="https://www.overleaf.com/project"
          target="_blank"
          rel="noreferrer"
          className="btn-quiet inline-flex items-center gap-1 text-[12.5px]"
        >
          Open Overleaf <ExternalLink size={13} />
        </a>
        <button
          type="button"
          onClick={onRefresh}
          disabled={busy || apiOnline === false}
          className="btn-quiet inline-flex items-center gap-1 text-[12px]"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          Regenerate
        </button>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <p className="field-label mb-0">{filename}</p>
          <span className="text-[11px] text-ink-soft">{tex ? `${tex.split("\n").length} lines` : ""}</span>
        </div>
        <pre className="max-h-[420px] overflow-auto rounded-xl border border-line bg-paper p-3 text-[10.5px] leading-relaxed text-ink">
          <code>{tex || (busy ? "% Generating…" : "% No LaTeX yet — press Regenerate.")}</code>
        </pre>
        <p className="mt-2 text-[10.5px] leading-snug text-ink-soft">
          The .tex uses the same data as the preview: name, contact, summary, skills, roles,
          education and only the visible bullets.
        </p>
      </div>
    </div>
  );
}
