"use client";

import { KeyRound, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { GROQ_MODELS } from "@/lib/types";

export function SettingsPanel({
  groqKey,
  onGroqKeyChange,
  model,
  onModelChange,
  onResetSample,
  onClearAll,
  onExportData,
}: {
  groqKey: string;
  onGroqKeyChange: (value: string) => void;
  model: string;
  onModelChange: (value: string) => void;
  onResetSample: () => void;
  onClearAll: () => void;
  onExportData: () => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <label className="field-label" htmlFor="groq-key">
          Groq API key
        </label>
        <div className="relative">
          <KeyRound size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            id="groq-key"
            type="password"
            className="field-input pl-8"
            value={groqKey}
            onChange={(e) => onGroqKeyChange(e.target.value)}
            placeholder="gsk_…"
            autoComplete="off"
          />
        </div>
        <p className="mt-1.5 flex gap-1.5 text-[11px] leading-snug text-ink-soft">
          <ShieldCheck size={13} className="mt-0.5 shrink-0 text-accent" />
          Stored only in your browser and sent per request. Never stored on the server. Leave empty to
          use the built-in local engine. The same key powers tailors, cover letters and the AI Builder.
        </p>
      </div>

      <div>
        <label className="field-label" htmlFor="model">
          Groq model
        </label>
        <select id="model" className="field-input" value={model} onChange={(e) => onModelChange(e.target.value)}>
          {GROQ_MODELS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <p className="rounded-xl border border-line bg-paper px-3 py-2.5 text-[11.5px] leading-snug text-ink-soft">
        Templates, colours, fonts and section order moved to the Design tab.
      </p>

      <div className="space-y-2 border-t border-line pt-4">
        <button
          type="button"
          onClick={onResetSample}
          className="flex items-center gap-2 text-[13px] font-semibold text-ink-soft hover:text-ink"
        >
          <RotateCcw size={14} /> Reset to sample resume
        </button>
        <button
          type="button"
          onClick={onExportData}
          className="flex items-center gap-2 text-[13px] font-semibold text-ink-soft hover:text-ink"
        >
          <ShieldCheck size={14} /> Export my data (JSON)
        </button>
        <button
          type="button"
          onClick={onClearAll}
          className="flex items-center gap-2 text-[13px] font-semibold text-danger hover:underline"
        >
          <Trash2 size={14} /> Clear everything
        </button>
      </div>
    </div>
  );
}
