"use client";

import type { Resume } from "@/lib/types";
import { visibleBullets } from "@/lib/resume";
import {
  DEFAULT_DESIGN,
  getTemplate,
  normalizeDesign,
  SECTION_LABELS,
  type DesignSettings,
  type FontId,
  type HeadingStyle,
  type SectionId,
} from "@/lib/templates";

/** The same React component renders every template for both the live preview
 *  and the print/PDF target — what you see is exactly what you export. */

const FONT_VAR: Record<FontId, string> = {
  serif: "var(--font-serif)",
  sans: "var(--font-sans)",
};

interface Ctx {
  r: Resume;
  accent: string;
  soft: string;
  font: FontId;
  heading: HeadingStyle;
  layout: string;
  density: "compact" | "normal" | "relaxed";
  order: SectionId[];
  hidden: Set<SectionId>;
  timeline?: boolean;
}

function spacing(density: Ctx["density"]) {
  if (density === "compact") {
    return {
      pad: "px-9 py-7",
      sec: "mt-3.5",
      role: "mb-2.5",
      text: "text-[11.5px]",
      detail: "text-[10px]",
    };
  }
  if (density === "relaxed") {
    return {
      pad: "px-12 py-12",
      sec: "mt-7",
      role: "mb-4",
      text: "text-[13px]",
      detail: "text-[11px]",
    };
  }
  return {
    pad: "px-10 py-10",
    sec: "mt-5",
    role: "mb-3.5",
    text: "text-[12.5px]",
    detail: "text-[10.5px]",
  };
}

export function resolveCanvasStyle(template: string, design?: Partial<DesignSettings>) {
  const spec = getTemplate(template);
  const d = normalizeDesign({ ...DEFAULT_DESIGN, ...design });
  const accent = d.accent !== "auto" ? d.accent : spec.palette.accent;
  const soft = d.accent !== "auto" ? `${accent}1a` : spec.palette.soft;
  const heading = d.heading !== "auto" ? d.heading : spec.heading;
  const font = d.font !== "auto" ? d.font : spec.font;
  return { spec, design: d, accent, soft, heading, font };
}

export function ResumeCanvas({
  resume,
  template,
  design,
}: {
  resume: Resume;
  template: string;
  design?: Partial<DesignSettings>;
}) {
  const isEmpty =
    !resume.name &&
    !resume.title &&
    !resume.summary &&
    resume.skills.length === 0 &&
    resume.experience.length === 0 &&
    resume.education.length === 0;

  if (isEmpty) {
    return (
      <article className="resume-doc grid min-h-[297mm] place-items-center bg-white px-10 py-10 text-center">
        <div>
          <p className="font-serif text-[20px] font-semibold text-neutral-500">Your resume appears here.</p>
          <p className="mt-2 max-w-xs text-[12.5px] leading-relaxed text-neutral-400">
            Start typing in Content, or import an existing resume. Every template uses the same data.
          </p>
        </div>
      </article>
    );
  }

  const { spec, design: d, accent, soft, heading, font } = resolveCanvasStyle(template, design);
  const ctx: Ctx = {
    r: resume,
    accent,
    soft,
    font,
    heading,
    layout: spec.layout,
    density: d.density,
    order: d.sectionOrder,
    hidden: new Set(d.hiddenSections),
  };

  if (spec.layout === "sidebar") return <SidebarLayout ctx={ctx} />;
  if (spec.layout === "banner") return <BannerLayout ctx={ctx} />;
  if (spec.layout === "timeline") return <TimelineLayout ctx={{ ...ctx, timeline: true }} />;
  if (spec.layout === "latex") return <LatexLayout ctx={ctx} />;
  return <SingleLayout ctx={ctx} />;
}

function hasContent(ctx: Ctx, id: SectionId): boolean {
  const r = ctx.r;
  if (id === "summary") return Boolean(r.summary.trim());
  if (id === "skills") return r.skills.some((s) => s.trim());
  if (id === "experience") return r.experience.length > 0;
  return r.education.length > 0;
}

function ContactLine({
  ctx,
  centered = false,
  light = false,
}: {
  ctx: Ctx;
  centered?: boolean;
  light?: boolean;
}) {
  const r = ctx.r;
  const parts = [r.location, r.email, r.phone, r.linkedin].filter((v) => v && v.trim());
  if (parts.length === 0) return null;
  const sep = centered ? " | " : "  ·  ";
  return (
    <p
      className={`mt-1.5 text-[10.5px] ${light ? "text-white/85" : "text-neutral-600"}`}
    >
      {parts.join(sep)}
    </p>
  );
}

function SectionHeading({ ctx, children }: { ctx: Ctx; children: React.ReactNode }) {
  const base = "font-sans text-[10px] font-bold uppercase tracking-[0.16em]";
  if (ctx.heading === "band") {
    return (
      <div className="mb-2">
        <h2 className={`${base} inline-block rounded-sm px-2 py-1 text-white`} style={{ backgroundColor: ctx.accent }}>
          {children}
        </h2>
      </div>
    );
  }
  if (ctx.heading === "caps") {
    return (
      <h2 className={`${base} mb-2.5`} style={{ color: ctx.accent }}>
        {children}
      </h2>
    );
  }
  return (
    <h2 className={`${base} mb-2 border-b pb-1`} style={{ color: ctx.accent, borderColor: ctx.accent }}>
      {children}
    </h2>
  );
}

function ExperienceList({ ctx }: { ctx: Ctx }) {
  const s = spacing(ctx.density);
  const items = ctx.r.experience.map((e) => {
    const bullets = visibleBullets(e);
    return (
      <div key={e.id} className={`avoid-break ${s.role}`}>
        <div className="flex items-baseline justify-between gap-3">
          <p className={`${s.text} font-bold leading-snug text-neutral-900`}>
            {e.role || "Role"}
            {e.company && <span className="font-normal text-neutral-600"> — {e.company}</span>}
          </p>
          {(e.start || e.end) && (
            <p className={`shrink-0 whitespace-nowrap ${s.detail} text-neutral-500`}>
              {e.start}
              {e.start && e.end ? " – " : ""}
              {e.end}
            </p>
          )}
        </div>
        {e.location && <p className={`${s.detail} text-neutral-500`}>{e.location}</p>}
        {bullets.length > 0 && (
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {bullets.map((b, i) => (
              <li key={i} className={`${s.text} leading-snug text-neutral-700`}>
                {b}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  });
  if (ctx.timeline) {
    return (
      <div className="ml-1 border-l-2 pl-4" style={{ borderColor: `${ctx.accent}40` }}>
        {items}
      </div>
    );
  }
  return <>{items}</>;
}

function EducationList({ ctx }: { ctx: Ctx }) {
  const s = spacing(ctx.density);
  return (
    <>
      {ctx.r.education.map((e) => {
        const title = [e.degree || e.school, e.degree && e.school ? `— ${e.school}` : ""]
          .filter(Boolean)
          .join(" ");
        const sub = e.field ? `${e.degree ? `in ${e.field}` : e.field}` : "";
        return (
          <div key={e.id} className="avoid-break mb-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className={`${s.text} font-bold text-neutral-900`}>
                {title || "Education"}
                {sub && <span className="font-normal text-neutral-700"> {sub}</span>}
              </p>
              {(e.start || e.end) && (
                <p className={`shrink-0 whitespace-nowrap ${s.detail} text-neutral-500`}>
                  {e.start}
                  {e.start && e.end ? " – " : ""}
                  {e.end}
                </p>
              )}
            </div>
            {e.notes && <p className={`${s.detail} text-neutral-600`}>{e.notes}</p>}
          </div>
        );
      })}
    </>
  );
}

function SkillsBody({ ctx }: { ctx: Ctx }) {
  const s = spacing(ctx.density);
  const skills = ctx.r.skills.filter((x) => x.trim());
  if (ctx.layout === "sidebar") {
    return (
      <ul className="space-y-0.5">
        {skills.map((skill) => (
          <li key={skill} className={`${s.text} leading-snug text-neutral-700`}>
            {skill}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <p className={`${s.text} leading-relaxed text-neutral-700`}>{skills.join("  ·  ")}</p>
  );
}

function SectionBody({ ctx, id }: { ctx: Ctx; id: SectionId }) {
  const s = spacing(ctx.density);
  if (id === "summary") {
    return <p className={`${s.text} leading-relaxed text-neutral-700`}>{ctx.r.summary}</p>;
  }
  if (id === "skills") return <SkillsBody ctx={ctx} />;
  if (id === "experience") return <ExperienceList ctx={ctx} />;
  return <EducationList ctx={ctx} />;
}

function StackedSections({ ctx }: { ctx: Ctx }) {
  const s = spacing(ctx.density);
  return (
    <>
      {ctx.order.map((id) =>
        ctx.hidden.has(id) || !hasContent(ctx, id) ? null : (
          <section key={id} className={s.sec}>
            <SectionHeading ctx={ctx}>{SECTION_LABELS[id]}</SectionHeading>
            <SectionBody ctx={ctx} id={id} />
          </section>
        ),
      )}
    </>
  );
}

function SingleLayout({ ctx }: { ctx: Ctx }) {
  const r = ctx.r;
  const s = spacing(ctx.density);
  return (
    <article
      className="resume-doc min-h-[297mm] bg-white text-neutral-800"
      style={{ fontFamily: FONT_VAR[ctx.font] }}
    >
      <div className={s.pad}>
        <header className="border-b pb-3" style={{ borderColor: `${ctx.accent}33` }}>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-neutral-900">
            {r.name || "Your Name"}
          </h1>
          {r.title && (
            <p className="mt-1 text-[13px] font-semibold" style={{ color: ctx.accent }}>
              {r.title}
            </p>
          )}
          <ContactLine ctx={ctx} />
        </header>
        <StackedSections ctx={ctx} />
      </div>
    </article>
  );
}

function SidebarLayout({ ctx }: { ctx: Ctx }) {
  const r = ctx.r;
  const sideIds: SectionId[] = ["skills", "education"];
  const sideOrder = ctx.order.filter((id) => sideIds.includes(id));
  const mainOrder = ctx.order.filter((id) => !sideIds.includes(id));
  return (
    <article
      className="resume-doc min-h-[297mm] bg-white text-neutral-800"
      style={{ fontFamily: FONT_VAR[ctx.font] }}
    >
      <header className="px-10 pb-4 pt-10">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-neutral-900">
          {r.name || "Your Name"}
        </h1>
        {r.title && (
          <p className="mt-1 text-[13px] font-semibold" style={{ color: ctx.accent }}>
            {r.title}
          </p>
        )}
        <ContactLine ctx={ctx} />
      </header>
      <div className="grid grid-cols-[0.85fr_2fr] gap-7 px-10 pb-10">
        <aside className="border-r border-neutral-200 pr-5">
          {sideOrder.map((id) =>
            ctx.hidden.has(id) || !hasContent(ctx, id) ? null : (
              <section key={id} className="mb-4">
                <SectionHeading ctx={ctx}>{SECTION_LABELS[id]}</SectionHeading>
                <SectionBody ctx={ctx} id={id} />
              </section>
            ),
          )}
        </aside>
        <div>
          {mainOrder.map((id) =>
            ctx.hidden.has(id) || !hasContent(ctx, id) ? null : (
              <section key={id} className="mb-4">
                <SectionHeading ctx={ctx}>{SECTION_LABELS[id]}</SectionHeading>
                <SectionBody ctx={ctx} id={id} />
              </section>
            ),
          )}
        </div>
      </div>
    </article>
  );
}

function BannerLayout({ ctx }: { ctx: Ctx }) {
  const r = ctx.r;
  const s = spacing(ctx.density);
  return (
    <article
      className="resume-doc min-h-[297mm] bg-white text-neutral-800"
      style={{ fontFamily: FONT_VAR[ctx.font] }}
    >
      <header className="px-10 py-7 text-white" style={{ backgroundColor: ctx.accent }}>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{r.name || "Your Name"}</h1>
        {r.title && <p className="mt-1 text-[13px] font-semibold text-white/85">{r.title}</p>}
        <ContactLine ctx={ctx} light />
      </header>
      <div className={`${s.pad} pt-4`}>
        <StackedSections ctx={ctx} />
      </div>
    </article>
  );
}

function TimelineLayout({ ctx }: { ctx: Ctx }) {
  const r = ctx.r;
  const s = spacing(ctx.density);
  return (
    <article
      className="resume-doc min-h-[297mm] bg-white text-neutral-800"
      style={{ fontFamily: FONT_VAR[ctx.font] }}
    >
      <div className={s.pad}>
        <header className="border-l-4 pl-4" style={{ borderColor: ctx.accent }}>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-neutral-900">
            {r.name || "Your Name"}
          </h1>
          {r.title && (
            <p className="mt-1 text-[13px] font-semibold" style={{ color: ctx.accent }}>
              {r.title}
            </p>
          )}
          <ContactLine ctx={ctx} />
        </header>
        <StackedSections ctx={ctx} />
      </div>
    </article>
  );
}

function LatexLayout({ ctx }: { ctx: Ctx }) {
  const r = ctx.r;
  return (
    <article
      className="resume-doc min-h-[297mm] bg-white px-12 py-10 text-neutral-900"
      style={{ fontFamily: FONT_VAR[ctx.font] }}
    >
      <header className="text-center">
        <h1 className="text-[28px] font-bold uppercase leading-tight tracking-[0.04em]">
          {r.name || "Your Name"}
        </h1>
        {r.title && <p className="mt-1 text-[12.5px] text-neutral-700">{r.title}</p>}
        <ContactLine ctx={ctx} centered />
      </header>
      <StackedSections ctx={ctx} />
    </article>
  );
}
