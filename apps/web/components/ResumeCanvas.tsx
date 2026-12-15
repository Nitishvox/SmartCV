"use client";

import type { Education, Experience, Resume, TemplateId } from "@/lib/types";
import { visibleBullets } from "@/lib/resume";

/** The same React component renders the live preview AND the print/PDF target —
 *  what you see is exactly what you export. Plain CSS, no tables, ATS-safe order. */

export function ResumeCanvas({ resume, template }: { resume: Resume; template: TemplateId }) {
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
            Start typing in Content, or import an existing resume. The preview and the PDF use the same layout.
          </p>
        </div>
      </article>
    );
  }

  if (template === "double") return <Double resume={resume} />;
  if (template === "timeline") return <Timeline resume={resume} />;
  if (template === "latex") return <Latex resume={resume} />;
  return <Single resume={resume} />;
}

const contactParts = (r: Resume) => [r.location, r.email, r.phone, r.linkedin].filter(Boolean);

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2 mt-5 border-b border-neutral-300 pb-1 font-sans text-[10px] font-bold uppercase tracking-[0.18em] text-accent">
      {children}
    </h2>
  );
}

function Role({ e }: { e: Experience }) {
  const bullets = visibleBullets(e);
  return (
    <div className="avoid-break mb-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13.5px] font-bold leading-snug text-neutral-900">
          {e.role || "Role"}
          {e.company && <span className="font-normal text-neutral-600"> — {e.company}</span>}
        </p>
        {(e.start || e.end) && (
          <p className="shrink-0 whitespace-nowrap text-[10.5px] text-neutral-500">
            {e.start}
            {e.start && e.end ? " – " : ""}
            {e.end}
          </p>
        )}
      </div>
      {e.location && <p className="text-[10.5px] text-neutral-500">{e.location}</p>}
      {bullets.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          {bullets.map((b, i) => (
            <li key={i} className="text-[12.5px] leading-snug text-neutral-700">
              {b}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EducationItem({ e }: { e: Education }) {
  return (
    <div className="avoid-break mb-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13px] font-bold text-neutral-900">
          {e.degree}
          {e.field && <span className="font-normal"> in {e.field}</span>}
        </p>
        {(e.start || e.end) && (
          <p className="shrink-0 whitespace-nowrap text-[10.5px] text-neutral-500">
            {e.start}
            {e.start && e.end ? " – " : ""}
            {e.end}
          </p>
        )}
      </div>
      <p className="text-[12.5px] text-neutral-600">
        {e.school}
        {e.notes ? ` — ${e.notes}` : ""}
      </p>
    </div>
  );
}

function Single({ resume: r }: { resume: Resume }) {
  const contact = contactParts(r);
  return (
    <article
      className="resume-doc min-h-[297mm] bg-white px-10 py-10 text-neutral-800"
      style={{ fontFamily: "var(--font-serif)" }}
    >
      <header className="border-b border-neutral-300 pb-4">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-neutral-900">
          {r.name || "Your Name"}
        </h1>
        {r.title && <p className="mt-1 text-[13px] font-semibold text-accent">{r.title}</p>}
        {contact.length > 0 && (
          <p className="mt-2 text-[10.5px] text-neutral-600">{contact.join("  ·  ")}</p>
        )}
      </header>

      {r.summary && (
        <section>
          <SectionHeading>Summary</SectionHeading>
          <p className="text-[12.5px] leading-relaxed text-neutral-700">{r.summary}</p>
        </section>
      )}

      {r.skills.length > 0 && (
        <section>
          <SectionHeading>Skills</SectionHeading>
          <p className="text-[12.5px] leading-relaxed text-neutral-700">{r.skills.join("  ·  ")}</p>
        </section>
      )}

      {r.experience.length > 0 && (
        <section>
          <SectionHeading>Experience</SectionHeading>
          {r.experience.map((e) => (
            <Role key={e.id} e={e} />
          ))}
        </section>
      )}

      {r.education.length > 0 && (
        <section>
          <SectionHeading>Education</SectionHeading>
          {r.education.map((e) => (
            <EducationItem key={e.id} e={e} />
          ))}
        </section>
      )}
    </article>
  );
}

function Double({ resume: r }: { resume: Resume }) {
  const contact = contactParts(r);
  return (
    <article
      className="resume-doc min-h-[297mm] bg-white px-10 py-10 text-neutral-800"
      style={{ fontFamily: "var(--font-serif)" }}
    >
      <header className="border-b border-neutral-300 pb-4">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-neutral-900">
          {r.name || "Your Name"}
        </h1>
        {r.title && <p className="mt-1 text-[13px] font-semibold text-accent">{r.title}</p>}
        {contact.length > 0 && (
          <p className="mt-2 text-[10.5px] text-neutral-600">{contact.join("  ·  ")}</p>
        )}
      </header>

      <div className="mt-5 grid grid-cols-[0.85fr_2fr] gap-7">
        <aside className="border-r border-neutral-200 pr-6">
          {r.skills.length > 0 && (
            <section>
              <SectionHeading>Skills</SectionHeading>
              <ul className="space-y-0.5">
                {r.skills.map((s) => (
                  <li key={s} className="text-[11.5px] leading-snug text-neutral-700">
                    {s}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {r.education.length > 0 && (
            <section>
              <SectionHeading>Education</SectionHeading>
              {r.education.map((e) => (
                <div key={e.id} className="avoid-break mb-3">
                  <p className="text-[11.5px] font-bold leading-snug text-neutral-800">
                    {e.degree}
                    {e.field ? `, ${e.field}` : ""}
                  </p>
                  <p className="text-[11px] leading-snug text-neutral-600">{e.school}</p>
                  {(e.start || e.end) && (
                    <p className="text-[10px] text-neutral-500">
                      {e.start}
                      {e.start && e.end ? " – " : ""}
                      {e.end}
                    </p>
                  )}
                  {e.notes && <p className="text-[10px] text-neutral-500">{e.notes}</p>}
                </div>
              ))}
            </section>
          )}
        </aside>

        <div>
          {r.summary && (
            <section>
              <SectionHeading>Profile</SectionHeading>
              <p className="text-[12.5px] leading-relaxed text-neutral-700">{r.summary}</p>
            </section>
          )}
          {r.experience.length > 0 && (
            <section>
              <SectionHeading>Experience</SectionHeading>
              {r.experience.map((e) => (
                <Role key={e.id} e={e} />
              ))}
            </section>
          )}
        </div>
      </div>
    </article>
  );
}

function LatexHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2 mt-5 border-b border-neutral-400 pb-0.5 text-[12px] font-semibold uppercase tracking-[0.16em] text-neutral-900">
      {children}
    </h2>
  );
}

/** Mirrors the Overleaf .tex export: centered header, small-caps rules, "Company | Location". */
function Latex({ resume: r }: { resume: Resume }) {
  const contact = contactParts(r);
  return (
    <article
      className="resume-doc min-h-[297mm] bg-white px-12 py-10 text-neutral-900"
      style={{ fontFamily: "var(--font-serif)" }}
    >
      <header className="text-center">
        <h1 className="text-[28px] font-bold uppercase leading-tight tracking-[0.04em]">
          {r.name || "Your Name"}
        </h1>
        {r.title && <p className="mt-1 text-[12.5px] text-neutral-700">{r.title}</p>}
        {contact.length > 0 && (
          <p className="mt-1.5 text-[10.5px] text-neutral-700">{contact.join(" | ")}</p>
        )}
      </header>

      {r.summary && (
        <section>
          <LatexHeading>Summary</LatexHeading>
          <p className="text-[12.5px] leading-relaxed text-neutral-800">{r.summary}</p>
        </section>
      )}

      {r.skills.length > 0 && (
        <section>
          <LatexHeading>Skills</LatexHeading>
          <p className="text-[12.5px] leading-relaxed text-neutral-800">{r.skills.join(", ")}</p>
        </section>
      )}

      {r.experience.length > 0 && (
        <section>
          <LatexHeading>Experience</LatexHeading>
          {r.experience.map((e) => (
            <div key={e.id} className="avoid-break mb-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-bold leading-snug">{e.role || "Role"}</p>
                {(e.start || e.end) && (
                  <p className="shrink-0 whitespace-nowrap text-[11px]">
                    {e.start}
                    {e.start && e.end ? " – " : ""}
                    {e.end}
                  </p>
                )}
              </div>
              <div className="flex items-baseline justify-between gap-3 text-[12px] italic text-neutral-700">
                <p>{e.company}</p>
                {e.location && <p className="shrink-0">{e.location}</p>}
              </div>
              {visibleBullets(e).length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {visibleBullets(e).map((b, i) => (
                    <li key={i} className="text-[12.5px] leading-snug text-neutral-800">
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {r.education.length > 0 && (
        <section>
          <LatexHeading>Education</LatexHeading>
          {r.education.map((e) => (
            <div key={e.id} className="avoid-break mb-2">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-bold leading-snug">{e.school}</p>
                {(e.start || e.end) && (
                  <p className="shrink-0 whitespace-nowrap text-[11px]">
                    {e.start}
                    {e.start && e.end ? " – " : ""}
                    {e.end}
                  </p>
                )}
              </div>
              <div className="flex items-baseline justify-between gap-3 text-[12px] italic text-neutral-700">
                <p>
                  {e.degree}
                  {e.field ? ` in ${e.field}` : ""}
                </p>
                {e.notes && <p className="shrink-0">{e.notes}</p>}
              </div>
            </div>
          ))}
        </section>
      )}
    </article>
  );
}

function Timeline({ resume: r }: { resume: Resume }) {
  const contact = contactParts(r);
  return (
    <article className="resume-doc min-h-[297mm] bg-white px-10 py-10 font-sans text-neutral-800">
      <header className="border-l-4 border-accent pl-4">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-neutral-900">
          {r.name || "Your Name"}
        </h1>
        {r.title && <p className="mt-1 text-[13px] font-semibold text-accent">{r.title}</p>}
        {contact.length > 0 && (
          <p className="mt-2 text-[10.5px] text-neutral-600">{contact.join("  ·  ")}</p>
        )}
      </header>

      {r.summary && (
        <section>
          <SectionHeading>About</SectionHeading>
          <p className="text-[12.5px] leading-relaxed text-neutral-700">{r.summary}</p>
        </section>
      )}

      {r.experience.length > 0 && (
        <section>
          <SectionHeading>Experience</SectionHeading>
          <div className="relative ml-1 border-l-2 border-accent/25 pl-5">
            {r.experience.map((e) => (
              <div key={e.id} className="avoid-break relative mb-5">
                <span className="absolute -left-[27px] top-1.5 h-2.5 w-2.5 rounded-full bg-accent" />
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[13.5px] font-bold leading-snug text-neutral-900">
                    {e.role || "Role"}
                    {e.company && <span className="font-normal text-neutral-600"> — {e.company}</span>}
                  </p>
                  {(e.start || e.end) && (
                    <p className="shrink-0 whitespace-nowrap text-[10.5px] text-neutral-500">
                      {e.start}
                      {e.start && e.end ? " – " : ""}
                      {e.end}
                    </p>
                  )}
                </div>
                {e.location && <p className="text-[10.5px] text-neutral-500">{e.location}</p>}
                {visibleBullets(e).length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {visibleBullets(e).map((b, i) => (
                      <li key={i} className="text-[12.5px] leading-snug text-neutral-700">
                        {b}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {r.skills.length > 0 && (
        <section>
          <SectionHeading>Skills</SectionHeading>
          <div className="flex flex-wrap gap-1.5">
            {r.skills.map((s) => (
              <span
                key={s}
                className="rounded-full border border-accent-line bg-accent-soft px-2.5 py-0.5 text-[10.5px] text-accent"
              >
                {s}
              </span>
            ))}
          </div>
        </section>
      )}

      {r.education.length > 0 && (
        <section>
          <SectionHeading>Education</SectionHeading>
          {r.education.map((e) => (
            <p key={e.id} className="mb-1 text-[12px] text-neutral-700">
              <strong>{e.degree}</strong>
              {e.field ? `, ${e.field}` : ""} — {e.school}{" "}
              <span className="text-neutral-500">
                ({e.start}
                {e.start && e.end ? "–" : ""}
                {e.end})
              </span>
            </p>
          ))}
        </section>
      )}
    </article>
  );
}
