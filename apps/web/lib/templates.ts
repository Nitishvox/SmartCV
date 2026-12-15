/**
 * Template system: 5 layouts × 10 palettes × 3 heading styles = 150 templates,
 * plus editable design settings (section order, hidden sections, font, heading
 * style, accent colour, density). Everything here is plain data; ResumeCanvas
 * renders any template from its spec.
 */

export type LayoutId = "single" | "sidebar" | "banner" | "timeline" | "latex";
export type FontId = "serif" | "sans";
export type HeadingStyle = "rule" | "band" | "caps";
export type SectionId = "summary" | "skills" | "experience" | "education" | "projects" | "certifications" | "achievements";
export type Density = "compact" | "normal" | "relaxed";

export interface Palette {
  id: string;
  name: string;
  accent: string;
  soft: string;
  font: FontId;
}

export const PALETTES: Palette[] = [
  { id: "evergreen", name: "Evergreen", accent: "#0d5c4a", soft: "#e7f0ec", font: "serif" },
  { id: "navy", name: "Navy", accent: "#1e3a8a", soft: "#e8edf9", font: "serif" },
  { id: "burgundy", name: "Burgundy", accent: "#7f1d1d", soft: "#f8e8e8", font: "serif" },
  { id: "plum", name: "Plum", accent: "#581c87", soft: "#f0e9f9", font: "serif" },
  { id: "amber", name: "Amber", accent: "#92400e", soft: "#faf0e4", font: "serif" },
  { id: "slate", name: "Slate", accent: "#334155", soft: "#eef1f5", font: "sans" },
  { id: "charcoal", name: "Charcoal", accent: "#1f2937", soft: "#eef0f2", font: "sans" },
  { id: "ocean", name: "Ocean", accent: "#0c4a6e", soft: "#e6f1f7", font: "sans" },
  { id: "forest", name: "Forest", accent: "#14532d", soft: "#e8f3ec", font: "sans" },
  { id: "rose", name: "Rose", accent: "#9f1239", soft: "#fbeaf0", font: "sans" },
];

export const LAYOUTS: { id: LayoutId; name: string; short: string; note: string }[] = [
  { id: "single", name: "Single Column", short: "Single", note: "ATS-safe default" },
  { id: "sidebar", name: "Sidebar", short: "Sidebar", note: "Two-column with side panel" },
  { id: "banner", name: "Header Banner", short: "Banner", note: "Colour band header" },
  { id: "timeline", name: "Timeline", short: "Timeline", note: "Story-led roles" },
  { id: "latex", name: "Overleaf", short: "LaTeX", note: "Classic LaTeX look" },
];

export const HEADING_STYLES: { id: HeadingStyle; name: string; note: string }[] = [
  { id: "rule", name: "Rule", note: "Underline under each heading" },
  { id: "band", name: "Band", note: "Filled label" },
  { id: "caps", name: "Caps", note: "Plain caps, no line" },
];

export interface TemplateSpec {
  id: string;
  name: string;
  layout: LayoutId;
  palette: Palette;
  heading: HeadingStyle;
  font: FontId;
  category: string;
  note: string;
}

function buildTemplates(): TemplateSpec[] {
  const out: TemplateSpec[] = [];
  for (const layout of LAYOUTS) {
    for (const palette of PALETTES) {
      for (const heading of HEADING_STYLES) {
        out.push({
          id: `t-${layout.id}-${palette.id}-${heading.id}`,
          name: `${palette.name} ${heading.name} ${layout.short}`,
          layout: layout.id,
          palette,
          heading: heading.id,
          font: layout.id === "latex" ? "serif" : palette.font,
          category: layout.name,
          note: layout.note,
        });
      }
    }
  }
  return out;
}

/** 150 templates. */
export const TEMPLATES: TemplateSpec[] = buildTemplates();

/** Saved ids from older versions still work. */
export const LEGACY_TEMPLATE_IDS: Record<string, string> = {
  single: "t-single-evergreen-rule",
  double: "t-sidebar-evergreen-rule",
  timeline: "t-timeline-evergreen-rule",
  latex: "t-latex-evergreen-rule",
};

export const DEFAULT_TEMPLATE_ID = LEGACY_TEMPLATE_IDS.single;

export function resolveTemplateId(id: string | null | undefined): string {
  if (!id) return DEFAULT_TEMPLATE_ID;
  if (LEGACY_TEMPLATE_IDS[id]) return LEGACY_TEMPLATE_IDS[id];
  return TEMPLATES.some((t) => t.id === id) ? id : DEFAULT_TEMPLATE_ID;
}

export function getTemplate(id: string | null | undefined): TemplateSpec {
  const resolved = resolveTemplateId(id);
  return TEMPLATES.find((t) => t.id === resolved) ?? TEMPLATES[0];
}

export const SECTIONS: { id: SectionId; label: string; hint: string }[] = [
  { id: "summary", label: "Summary", hint: "Short profile at the top" },
  { id: "skills", label: "Skills", hint: "Plain-text skill list" },
  { id: "experience", label: "Experience", hint: "Roles and bullets" },
  { id: "education", label: "Education", hint: "School and degree" },
  { id: "projects", label: "Projects", hint: "Things you built or shipped" },
  { id: "certifications", label: "Certifications", hint: "Certificates and courses" },
  { id: "achievements", label: "Achievements", hint: "Awards and notable results" },
];

export const SECTION_LABELS: Record<SectionId, string> = {
  summary: "Summary",
  skills: "Skills",
  experience: "Experience",
  education: "Education",
  projects: "Projects",
  certifications: "Certifications",
  achievements: "Achievements",
};

export const DEFAULT_SECTION_ORDER: SectionId[] = ["summary", "skills", "experience", "education", "projects", "certifications", "achievements"];

export interface DesignSettings {
  sectionOrder: SectionId[];
  hiddenSections: SectionId[];
  density: Density;
  font: "auto" | FontId;
  heading: "auto" | HeadingStyle;
  accent: "auto" | string;
}

export const DEFAULT_DESIGN: DesignSettings = {
  sectionOrder: DEFAULT_SECTION_ORDER,
  hiddenSections: [],
  density: "normal",
  font: "auto",
  heading: "auto",
  accent: "auto",
};

export function normalizeDesign(input: Partial<DesignSettings> | null | undefined): DesignSettings {
  const base = input ?? {};
  const order = Array.isArray(base.sectionOrder)
    ? base.sectionOrder.filter((s): s is SectionId => DEFAULT_SECTION_ORDER.includes(s as SectionId))
    : [];
  for (const s of DEFAULT_SECTION_ORDER) if (!order.includes(s)) order.push(s);
  const hidden = Array.isArray(base.hiddenSections)
    ? base.hiddenSections.filter((s): s is SectionId => DEFAULT_SECTION_ORDER.includes(s as SectionId))
    : [];
  return {
    sectionOrder: order,
    hiddenSections: hidden,
    density: base.density === "compact" || base.density === "relaxed" ? base.density : "normal",
    font: base.font === "serif" || base.font === "sans" ? base.font : "auto",
    heading: base.heading === "rule" || base.heading === "band" || base.heading === "caps" ? base.heading : "auto",
    accent: typeof base.accent === "string" && base.accent ? base.accent : "auto",
  };
}
