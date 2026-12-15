"use client";

import type { ScoreBreakdown } from "@/lib/types";

function ScoreRing({ score, tone }: { score: number; tone: "accent" | "ink" }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const safe = Math.min(100, Math.max(0, score));
  const stroke = tone === "accent" ? "var(--color-accent)" : "#3c3a33";
  return (
    <div className="relative h-16 w-16 shrink-0" role="img" aria-label={`${score} out of 100`}>
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
        <circle cx="32" cy="32" r={radius} fill="none" stroke="#e8e4d9" strokeWidth="6" />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - safe / 100)}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[15px] font-bold tabular-nums text-ink">
        {score}
      </span>
    </div>
  );
}

function dotClass(score: number) {
  if (score >= 80) return "bg-accent";
  if (score >= 50) return "bg-warn";
  return "bg-danger";
}

function Breakdown({ items }: { items: ScoreBreakdown[] }) {
  return (
    <ul className="mt-3 space-y-2">
      {items.map((b) => (
        <li key={b.label} className="grid grid-cols-[8px_1fr_auto] items-start gap-2">
          <span className={`mt-1.5 h-1.5 w-1.5 rounded-full ${dotClass(b.score)}`} />
          <div>
            <p className="text-[12px] font-semibold leading-snug text-ink">
              {b.label}
              <span className="ml-1 font-normal text-ink-soft">· {b.weight}%</span>
            </p>
            <p className="text-[11px] leading-snug text-ink-soft">{b.detail}</p>
          </div>
          <span className="text-[11.5px] font-semibold tabular-nums text-ink-soft">{b.score}</span>
        </li>
      ))}
    </ul>
  );
}

export function ScorePanel({
  format,
  formatBreakdown,
  match,
  matchBreakdown,
  hasJd,
}: {
  format: number;
  formatBreakdown: ScoreBreakdown[];
  match: number | null;
  matchBreakdown: ScoreBreakdown[];
  hasJd: boolean;
}) {
  return (
    <div className="card p-4">
      <div className="flex items-start gap-3">
        <ScoreRing score={format} tone="accent" />
        <div>
          <p className="text-[13px] font-bold text-ink">Format Score</p>
          <p className="mt-0.5 text-[11.5px] leading-snug text-ink-soft">
            Does this resume survive machine extraction? No job description needed.
          </p>
        </div>
      </div>
      <Breakdown items={formatBreakdown} />
      <p className="mt-3 border-t border-line pt-3 text-[10.5px] leading-snug text-ink-soft">
        Plain code — reading order, contact details, headings, dates and content depth. No LLM guess.
      </p>

      <div className="mt-4 border-t border-line pt-4">
        {hasJd && match !== null ? (
          <>
            <div className="flex items-start gap-3">
              <ScoreRing score={match} tone="ink" />
              <div>
                <p className="text-[13px] font-bold text-ink">Job Match Score</p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-ink-soft">
                  How well this resume covers this specific posting.
                </p>
              </div>
            </div>
            <Breakdown items={matchBreakdown} />
            <p className="mt-3 border-t border-line pt-3 text-[10.5px] leading-snug text-ink-soft">
              Plain code — required keyword overlap, skills coverage, title match, section completeness, date consistency and quantified impact.
            </p>
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-paper p-3">
            <p className="text-[12.5px] font-semibold text-ink">No job description yet.</p>
            <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
              Paste one in Tailor or in the paste test below to unlock the Job Match Score. We never invent a match number without a target job.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
