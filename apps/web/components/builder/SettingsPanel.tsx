"use client";

import { KeyRound, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { GROQ_MODELS, TEMPLATES, type TemplateId } from "@/lib/types";

export function SettingsPanel({
  groqKey,
  onGroqKeyChange,
  model,
  onModelChange,
  template,
  onTemplateChange,
  onResetSample,
  onClearAll,
}: {
  groqKey: string;
  onGroqKeyChange: (value: string) => void;
  model: string;
  onModelChange: (value: string) => void;
  template: TemplateId;
  onTemplateChange: (value: TemplateId) => void;
  onResetSample: () => void;
  onClearAll: () => void;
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
          use the built-in local engine.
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

      <div>
        <p className="field-label">Template</p>
        <div className="grid grid-cols-2 gap-2">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTemplateChange(t.id)}
              aria-pressed={template === t.id}
              className={`rounded-xl border p-2.5 text-left ${
                template === t.id
                  ? "border-accent bg-accent-soft ring-2 ring-accent/20"
                  : "border-line bg-white hover:bg-paper"
              }`}
            >
              <p className="text-[12px] font-bold text-ink">{t.name}</p>
              <p className="text-[10.5px] leading-tight text-ink-soft">{t.note}</p>
            </button>
          ))}
        </div>
      </div>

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
          onClick={onClearAll}
          className="flex items-center gap-2 text-[13px] font-semibold text-danger hover:underline"
        >
          <Trash2 size={14} /> Clear everything
        </button>
      </div>
    </div>
  );
}
