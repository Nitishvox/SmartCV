"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Palette, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import {
  HEADING_STYLES,
  LAYOUTS,
  PALETTES,
  SECTIONS,
  TEMPLATES,
  type DesignSettings,
  type Density,
  type FontId,
  type HeadingStyle,
  type SectionId,
  type TemplateSpec,
} from "@/lib/templates";

function MiniThumb({ spec }: { spec: TemplateSpec }) {
  const { accent, soft } = spec.palette;
  return (
    <div
      className="h-[70px] overflow-hidden rounded-md border border-neutral-200 bg-white p-1.5"
      style={{ fontFamily: spec.font === "serif" ? "var(--font-serif)" : "var(--font-sans)" }}
    >
      {spec.layout === "banner" && (
        <div>
          <div className="-m-1.5 mb-1 h-5" style={{ backgroundColor: accent }} />
          <div className="space-y-0.5">
            <div className="h-1 w-3/4 rounded bg-neutral-300" />
            <div className="h-1 w-full rounded bg-neutral-200" />
            <div className="h-1 w-5/6 rounded bg-neutral-200" />
            <div className="h-1 w-2/3 rounded bg-neutral-200" />
          </div>
        </div>
      )}
      {spec.layout === "sidebar" && (
        <div className="grid h-full grid-cols-[1fr_2fr] gap-1.5">
          <div className="space-y-1 border-r border-neutral-200 pr-1.5">
            <div className="h-1.5 w-full rounded" style={{ backgroundColor: accent }} />
            <div className="h-1 w-2/3 rounded bg-neutral-300" />
            <div className="h-1 w-3/4 rounded bg-neutral-200" />
            <div className="h-1 w-1/2 rounded bg-neutral-200" />
          </div>
          <div className="space-y-1">
            <div className="h-1 w-1/2 rounded" style={{ backgroundColor: soft }} />
            <div className="h-1.5 w-2/3 rounded bg-neutral-500" />
            <div className="h-1 w-full rounded bg-neutral-200" />
            <div className="h-1 w-5/6 rounded bg-neutral-200" />
            <div className="h-1 w-3/4 rounded bg-neutral-200" />
          </div>
        </div>
      )}
      {spec.layout === "timeline" && (
        <div className="flex h-full gap-1.5">
          <div className="ml-1 w-0.5 rounded" style={{ backgroundColor: accent }} />
          <div className="flex-1 space-y-1">
            <div className="h-1.5 w-1/2 rounded bg-neutral-500" />
            <div className="h-1 w-full rounded bg-neutral-200" />
            <div className="h-1 w-5/6 rounded bg-neutral-200" />
            <div className="h-1 w-2/3 rounded bg-neutral-200" />
            <div className="h-1 w-3/4 rounded bg-neutral-200" />
          </div>
        </div>
      )}
      {spec.layout === "latex" && (
        <div className="space-y-1 text-center">
          <div className="mx-auto h-1.5 w-1/2 rounded bg-neutral-800" />
          <div className="mx-auto h-1 w-1/3 rounded bg-neutral-300" />
          <div className="mx-auto h-[2px] w-full rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-full rounded bg-neutral-200" />
          <div className="h-1 w-11/12 rounded bg-neutral-200" />
          <div className="h-1 w-4/5 rounded bg-neutral-200" />
        </div>
      )}
      {spec.layout === "single" && (
        <div className="space-y-1">
          <div className="h-1.5 w-1/2 rounded bg-neutral-800" />
          <div className="h-1 w-1/3 rounded bg-neutral-300" />
          {spec.heading === "band" ? (
            <div className="h-1.5 w-1/3 rounded-sm" style={{ backgroundColor: accent }} />
          ) : (
            <div className="h-[2px] w-full rounded" style={{ backgroundColor: accent }} />
          )}
          <div className="h-1 w-full rounded bg-neutral-200" />
          <div className="h-1 w-5/6 rounded bg-neutral-200" />
          <div className="h-1 w-3/4 rounded bg-neutral-200" />
        </div>
      )}
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <p className="field-label">{label}</p>
      <div className="flex flex-wrap gap-1 rounded-lg border border-line bg-paper p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
            className={`flex-1 rounded-md px-2 py-1.5 text-[11.5px] font-semibold transition-colors ${
              value === option.value ? "bg-ink text-white" : "text-ink-soft hover:bg-paper-2"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function DesignPanel({
  template,
  onTemplateChange,
  design,
  onDesignChange,
  onMoveSection,
  onToggleSection,
  onResetDesign,
}: {
  template: string;
  onTemplateChange: (id: string) => void;
  design: DesignSettings;
  onDesignChange: (patch: Partial<DesignSettings>) => void;
  onMoveSection: (id: SectionId, direction: -1 | 1) => void;
  onToggleSection: (id: SectionId) => void;
  onResetDesign: () => void;
}) {
  const [layoutFilter, setLayoutFilter] = useState<string>("All");
  const [query, setQuery] = useState("");

  const current = TEMPLATES.find((t) => t.id === template) ?? TEMPLATES[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TEMPLATES.filter((t) => {
      if (layoutFilter !== "All" && t.category !== layoutFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.palette.name.toLowerCase().includes(q) ||
        t.heading.toLowerCase().includes(q)
      );
    });
  }, [layoutFilter, query]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-ink p-4 text-white">
        <p className="flex items-center gap-2 text-[13.5px] font-bold">
          <Palette size={16} className="text-accent-line" /> 150 templates. Every part is editable.
        </p>
        <p className="mt-1 text-[12px] leading-snug text-white/70">
          Pick a design, then move sections up or down, hide a section, change the font, heading
          style, accent colour or spacing. The preview updates as you go.
        </p>
        <p className="mt-2 text-[11px] text-white/55">
          Current: {current.name} · {current.category}
        </p>
      </div>

      <div className="card space-y-3 p-4">
        <p className="flex items-center gap-2 text-[13px] font-bold text-ink">
          <SlidersHorizontal size={15} className="text-accent" /> Style controls
        </p>

        <Segmented
          label="Text size & spacing"
          value={design.density}
          options={[
            { value: "compact" as Density, label: "Compact" },
            { value: "normal" as Density, label: "Normal" },
            { value: "relaxed" as Density, label: "Relaxed" },
          ]}
          onChange={(density) => onDesignChange({ density })}
        />

        <Segmented
          label="Font"
          value={design.font}
          options={[
            { value: "auto" as const, label: "Template" },
            { value: "serif" as FontId, label: "Serif" },
            { value: "sans" as FontId, label: "Sans" },
          ]}
          onChange={(font) => onDesignChange({ font })}
        />

        <Segmented
          label="Section heading"
          value={design.heading}
          options={[
            { value: "auto" as const, label: "Template" },
            ...HEADING_STYLES.map((h) => ({ value: h.id as HeadingStyle, label: h.name })),
          ]}
          onChange={(heading) => onDesignChange({ heading })}
        />

        <div>
          <p className="field-label">Accent colour</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDesignChange({ accent: "auto" })}
              aria-pressed={design.accent === "auto"}
              className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                design.accent === "auto"
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-line bg-white text-ink-soft hover:bg-paper"
              }`}
            >
              Template
            </button>
            {PALETTES.map((palette) => (
              <button
                key={palette.id}
                type="button"
                title={palette.name}
                aria-label={`Accent ${palette.name}`}
                aria-pressed={design.accent === palette.accent}
                onClick={() => onDesignChange({ accent: palette.accent })}
                className={`h-6 w-6 rounded-full border-2 ${
                  design.accent === palette.accent ? "border-ink" : "border-transparent"
                }`}
                style={{ backgroundColor: palette.accent }}
              />
            ))}
            <label className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-md border border-line bg-white px-2 py-1 text-[11px] font-semibold text-ink-soft hover:bg-paper">
              Custom
              <input
                type="color"
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                value={design.accent === "auto" ? current.palette.accent : design.accent}
                onChange={(e) => onDesignChange({ accent: e.target.value })}
                aria-label="Custom accent colour"
              />
            </label>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetDesign}
          className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-soft hover:text-ink"
        >
          <RotateCcw size={13} /> Reset style controls
        </button>
      </div>

      <div className="card p-4">
        <p className="text-[13px] font-bold text-ink">Section order & visibility</p>
        <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
          Move any section up or down. Hide a section for this version; your content stays saved.
          In the Sidebar template, Skills and Education sit in the side panel.
        </p>
        <ul className="mt-3 space-y-2">
          {design.sectionOrder.map((id, index) => {
            const meta = SECTIONS.find((s) => s.id === id);
            const hidden = design.hiddenSections.includes(id);
            return (
              <li
                key={id}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${
                  hidden ? "border-dashed border-line bg-paper" : "border-line bg-white"
                }`}
              >
                <span className="w-4 text-center text-[11px] font-bold text-ink-soft">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className={`text-[12.5px] font-semibold ${hidden ? "text-ink-soft line-through" : "text-ink"}`}>
                    {meta?.label ?? id}
                  </p>
                  <p className="text-[10.5px] text-ink-soft">{meta?.hint}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onMoveSection(id, -1)}
                  disabled={index === 0}
                  aria-label={`Move ${meta?.label ?? id} up`}
                  className="rounded-md border border-line p-1 text-ink-soft hover:bg-paper-2 disabled:opacity-30"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveSection(id, 1)}
                  disabled={index === design.sectionOrder.length - 1}
                  aria-label={`Move ${meta?.label ?? id} down`}
                  className="rounded-md border border-line p-1 text-ink-soft hover:bg-paper-2 disabled:opacity-30"
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSection(id)}
                  aria-pressed={hidden}
                  aria-label={hidden ? `Show ${meta?.label ?? id}` : `Hide ${meta?.label ?? id}`}
                  title={hidden ? "Show section" : "Hide section"}
                  className={`rounded-md p-1 ${
                    hidden ? "text-ink-soft hover:text-ink" : "text-accent hover:bg-accent-soft"
                  }`}
                >
                  {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="card p-4">
        <p className="text-[13px] font-bold text-ink">Template gallery</p>
        <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
          {LAYOUTS.length} layouts × {PALETTES.length} palettes × {HEADING_STYLES.length} heading styles
          = {TEMPLATES.length} templates.
        </p>

        <div className="relative mt-3">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            className="field-input pl-8"
            placeholder="Search by name, colour, heading…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search templates"
          />
        </div>

        <div className="mt-2 flex flex-wrap gap-1">
          {["All", ...LAYOUTS.map((l) => l.name)].map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setLayoutFilter(name)}
              aria-pressed={layoutFilter === name}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                layoutFilter === name
                  ? "border-ink bg-ink text-white"
                  : "border-line bg-white text-ink-soft hover:bg-paper"
              }`}
            >
              {name === "All" ? "All layouts" : name}
            </button>
          ))}
        </div>

        <p className="mt-2 text-[10.5px] text-ink-soft">
          Showing {filtered.length} of {TEMPLATES.length} templates
        </p>

        <div className="mt-2 grid max-h-[440px] grid-cols-2 gap-2 overflow-y-auto pr-1">
          {filtered.map((t) => {
            const active = t.id === template;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTemplateChange(t.id)}
                aria-pressed={active}
                title={`${t.name} — ${t.note}`}
                className={`rounded-lg border p-1.5 text-left transition-colors ${
                  active
                    ? "border-accent bg-accent-soft ring-2 ring-accent/20"
                    : "border-line bg-white hover:bg-paper"
                }`}
              >
                <MiniThumb spec={t} />
                <p className="mt-1 truncate text-[11px] font-bold text-ink">{t.name}</p>
                <p className="truncate text-[10px] text-ink-soft">
                  {t.category} · {t.note}
                </p>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="col-span-2 rounded-lg border border-dashed border-line p-3 text-[11.5px] text-ink-soft">
              No template matches that search.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
