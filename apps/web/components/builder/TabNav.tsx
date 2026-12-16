"use client";

import type { LucideIcon } from "lucide-react";

export type TabItem<T extends string = string> = {
  id: T;
  label: string;
  icon: LucideIcon;
};

/**
 * Two-row tab bar used across the builder.
 * The active pill is the button's own background, so it can never overlap
 * another tab, even when a row wraps to a second line.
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
  return (
    <div
      role="tablist"
      aria-label={label}
      className="shrink-0 border-b border-line bg-white px-4 pt-3 pb-2.5"
    >
      <div className="flex flex-col gap-2">
        {rows.map((row, rowIndex) => (
          <div
            key={rowIndex}
            className="flex flex-wrap items-center gap-x-1 gap-y-2"
          >
            {row.map(({ id, label: text, icon: Icon }) => {
              const badge = badges?.[id];
              return (
                <button
                  key={id}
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
    </div>
  );
}
