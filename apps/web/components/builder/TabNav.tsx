"use client";

import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";

export type TabItem<T extends string = string> = {
  id: T;
  label: string;
  icon: LucideIcon;
};

type Indicator = { left: number; width: number };

/**
 * Two-row tab bar used across the builder.
 * Active tab = dark pill with white icon + text and a sliding indicator.
 */
export function TabNav<T extends string>({
  rows,
  active,
  onChange,
  label,
  badges,
}: {
  rows: TabItem<T>[][];
  active: T;
  onChange: (id: T) => void;
  label: string;
  badges?: Partial<Record<T, number>>;
}) {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const buttonRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const [indicators, setIndicators] = useState<(Indicator | null)[]>(() =>
    rows.map(() => null),
  );

  useEffect(() => {
    const measure = () => {
      setIndicators(
        rows.map((row, rowIndex) => {
          const rowEl = rowRefs.current[rowIndex];
          const btn = row.some((t) => t.id === active) ? buttonRefs.current[active] : null;
          if (!rowEl || !btn) return null;
          const r = btn.getBoundingClientRect();
          const rr = rowEl.getBoundingClientRect();
          return { left: r.left - rr.left, width: r.width };
        }),
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    rowRefs.current.forEach((el) => {
      if (el) ro.observe(el);
    });
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active, rows]);

  return (
    <div
      role="tablist"
      aria-label={label}
      className="shrink-0 border-b border-line bg-white px-4 pt-3 pb-2.5"
    >
      {rows.map((row, rowIndex) => (
        <div
          key={rowIndex}
          ref={(el) => {
            rowRefs.current[rowIndex] = el;
          }}
          className={`relative flex flex-wrap items-center gap-x-1 gap-y-1 ${
            rowIndex > 0 ? "mt-1" : ""
          }`}
        >
          {indicators[rowIndex] && (
            <span
              aria-hidden
              className="tab-indicator"
              style={{
                left: indicators[rowIndex]!.left,
                width: indicators[rowIndex]!.width,
              }}
            />
          )}
          {row.map(({ id, label: text, icon: Icon }) => {
            const badge = badges?.[id];
            return (
              <button
                key={id}
                ref={(el) => {
                  buttonRefs.current[id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active === id}
                onClick={() => onChange(id)}
                className="tab"
              >
                <Icon size={14} strokeWidth={2} aria-hidden />
                <span>{text}</span>
                {badge ? <span className="tab-badge">{badge}</span> : null}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
