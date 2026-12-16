"use client";

import { ArrowRight, Bot, Check, Link2, Loader2, ShieldAlert, Wand2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { AgentResult } from "@/lib/types";

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof requestAnimationFrame === "undefined") {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 450;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(value * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    setShown(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <span className="inline-block tabular-nums">{shown}</span>;
}

export function TailorPanel({
  jd,
  onJdChange,
  jdUrl,
  onJdUrlChange,
  onFetchUrl,
  onLoadSample,
  onTailor,
  busy,
  result,
  pendingCount,
  onReview,
  hasKey,
}: {
  jd: string;
  onJdChange: (value: string) => void;
  jdUrl: string;
  onJdUrlChange: (value: string) => void;
  onFetchUrl: () => void;
  onLoadSample: () => void;
  onTailor: () => void;
  busy: "tailor" | "fetch" | null;
  result: AgentResult | null;
  pendingCount: number;
  onReview: () => void;
  hasKey: boolean;
}) {
  const ready = Boolean(jd.trim()) && busy !== "tailor";

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-ink p-4 text-white">
        <p className="flex items-center gap-2 text-[13.5px] font-bold">
          <Bot size={16} className="text-accent-line" /> Scoped tailoring pipeline
        </p>
        <p className="mt-1 text-[12px] leading-snug text-white/70">
          Read the job → find keyword gaps → rewrite bullets → safety-check every edit → score.
          Nothing is applied until you accept each suggestion.
        </p>
        <p className="mt-2 text-[11px] text-white/50">
          {hasKey ? "Groq key set — full AI rewrites." : "No Groq key — the built-in local engine does light polish only."}
        </p>
      </div>

      <div>
        <label className="field-label" htmlFor="jd-url">
          Job description URL
        </label>
        <div className="flex gap-2">
          <input
            id="jd-url"
            className="field-input"
            placeholder="https://boards.greenhouse.io/…"
            value={jdUrl}
            onChange={(e) => onJdUrlChange(e.target.value)}
          />
          <button
            type="button"
            onClick={onFetchUrl}
            disabled={busy === "fetch" || !jdUrl.trim()}
            className="btn btn-dark shrink-0 px-3 text-[12.5px]"
          >
            {busy === "fetch" ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />} Fetch
          </button>
        </div>
        <p className="mt-1 text-[10.5px] text-ink-soft">
          Best-effort fetch. If the page blocks it, paste the text below.
        </p>
      </div>

      <div>
        <label className="field-label" htmlFor="jd-text">
          Job description
        </label>
        <textarea
          id="jd-text"
          rows={10}
          className="field-input"
          value={jd}
          onChange={(e) => onJdChange(e.target.value)}
          placeholder="Paste the full job posting here…"
        />
        <div className="mt-1.5 flex justify-between">
          <button type="button" onClick={onLoadSample} className="btn-quiet text-[12px]">
            Load sample JD
          </button>
          <span className="text-[11px] text-ink-soft">{jd.length} characters</span>
        </div>
      </div>

      <button
        type="button"
        onClick={onTailor}
        disabled={busy === "tailor" || !jd.trim()}
        className={`btn btn-primary w-full py-3 text-[13.5px] ${ready ? "btn-ready" : ""}`}
        title={jd.trim() ? undefined : "Paste a job description first"}
      >
        {busy === "tailor" ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
        {busy === "tailor" ? "Agent is working…" : "Tailor my resume to this job"}
      </button>
      {!jd.trim() && (
        <p className="text-[11px] leading-snug text-ink-soft">
          Paste a job description to turn this button on.
        </p>
      )}

      {busy === "tailor" && (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-paper-2" />
          ))}
        </div>
      )}

      {result && (
        <div className="space-y-3">
          {result.steps.map((step) => (
            <p key={step} className="flex gap-2 text-[12px] leading-snug text-ink-soft">
              <Check size={14} className="mt-0.5 shrink-0 text-accent" />
              {step}
            </p>
          ))}
          {result.warnings.map((warning) => (
            <p
              key={warning}
              className="flex gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[12px] leading-snug text-warn"
            >
              <ShieldAlert size={14} className="mt-0.5 shrink-0" />
              {warning}
            </p>
          ))}

          <div
            key={`${result.matched_keywords.length}-${result.missing_keywords.length}`}
            className="grid grid-cols-2 gap-3"
          >
            <div className="rounded-xl border border-accent-line bg-accent-soft/60 p-3">
              <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-accent">
                Matched (<CountUp value={result.matched_keywords.length} />)
              </p>
              {result.matched_keywords.map((k) => (
                <span key={k} className="mr-1 mb-1 inline-block rounded bg-white/70 px-1.5 py-0.5 text-[10.5px] text-accent">
                  {k}
                </span>
              ))}
              {result.matched_keywords.length === 0 && <p className="text-[11px] text-ink-soft">None yet</p>}
            </div>
            <div className="flash-in rounded-xl border border-warn-line bg-warn-soft p-3">
              <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-warn">
                Gaps (<CountUp value={result.missing_keywords.length} />)
              </p>
              {result.missing_keywords.map((k) => (
                <span key={k} className="mr-1 mb-1 inline-block rounded bg-white/70 px-1.5 py-0.5 text-[10.5px] text-warn">
                  {k}
                </span>
              ))}
              {result.missing_keywords.length === 0 && <p className="text-[11px] text-ink-soft">No gaps detected</p>}
            </div>
          </div>

          <p className="text-[12px] leading-snug text-ink-soft">
            {pendingCount} suggestion{pendingCount === 1 ? "" : "s"} waiting. Review them inline next to each
            bullet in Content.
          </p>
          {pendingCount > 0 && (
            <button type="button" onClick={onReview} className="btn-quiet flex items-center gap-1 text-[12.5px]">
              Review suggestions <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
