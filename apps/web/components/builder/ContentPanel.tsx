"use client";

import { Award, Briefcase, Check, Eye, EyeOff, FolderKanban, GraduationCap, LayoutList, Loader2, Plus, Trash2, Wand2, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState, useEffect } from "react";
import { SuggestionCard } from "@/components/SuggestionCard";
import type {
  BulletSuggestion,
  Certification,
  CustomSection,
  Education,
  Experience,
  Project,
  Resume,
} from "@/lib/types";

function Group({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-[16px] font-semibold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function formatSaved(ts: number, now: number): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return "earlier";
}

function EmptyState({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-dashed border-line bg-paper px-3 py-2.5 text-[12px] text-ink-soft">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white text-accent">
        <Icon size={14} />
      </span>
      <span>{children}</span>
    </div>
  );
}

export function ContentPanel({
  resume,
  onPatch,
  onPatchExperience,
  onPatchEducation,
  onAddExperience,
  onRemoveExperience,
  onAddBullet,
  onRemoveBullet,
  onToggleBullet,
  onAddEducation,
  onRemoveEducation,
  onAddProject,
  onRemoveProject,
  onPatchProject,
  onAddProjectBullet,
  onRemoveProjectBullet,
  onToggleProjectBullet,
  onAddCertification,
  onRemoveCertification,
  onPatchCertification,
  onAddCustomSection,
  onRemoveCustomSection,
  onPatchCustomSection,
  suggestionFor,
  onAcceptSuggestion,
  onRejectSuggestion,
  summarySuggestion,
  summaryDecided,
  onAcceptSummary,
  onRejectSummary,
  hiddenSections = [],
  onToggleSection,
  savedAt,
  onImproveBullet,
  improvingBullet = null,
  bulletAiSuggestionFor,
  onAcceptBulletAi,
  onRejectBulletAi,
  onImproveProjectBullet,
  improvingProjectBullet = null,
  projectBulletAiSuggestionFor,
  onAcceptProjectBulletAi,
  onRejectProjectBulletAi,
}: {
  resume: Resume;
  onPatch: (patch: Partial<Resume>) => void;
  onPatchExperience: (id: string, patch: Partial<Experience>) => void;
  onPatchEducation: (id: string, patch: Partial<Education>) => void;
  onAddExperience: () => void;
  onRemoveExperience: (id: string) => void;
  onAddBullet: (expId: string) => void;
  onRemoveBullet: (expId: string, index: number) => void;
  onToggleBullet: (expId: string, index: number) => void;
  onAddEducation: () => void;
  onRemoveEducation: (id: string) => void;
  onAddProject: () => void;
  onRemoveProject: (id: string) => void;
  onPatchProject: (id: string, patch: Partial<Project>) => void;
  onAddProjectBullet: (projectId: string) => void;
  onRemoveProjectBullet: (projectId: string, index: number) => void;
  onToggleProjectBullet: (projectId: string, index: number) => void;
  onAddCertification: () => void;
  onRemoveCertification: (id: string) => void;
  onPatchCertification: (id: string, patch: Partial<Certification>) => void;
  onAddCustomSection: () => void;
  onRemoveCustomSection: (id: string) => void;
  onPatchCustomSection: (id: string, patch: Partial<CustomSection>) => void;
  suggestionFor: (expIndex: number, bulletIndex: number) => BulletSuggestion | undefined;
  onAcceptSuggestion: (s: BulletSuggestion) => void;
  onRejectSuggestion: (expIndex: number, bulletIndex: number) => void;
  summarySuggestion: string | null;
  summaryDecided: boolean;
  onAcceptSummary: () => void;
  onRejectSummary: () => void;
  hiddenSections?: string[];
  onToggleSection?: (id: string) => void;
  savedAt?: number | null;
  onImproveBullet?: (expIndex: number, bulletIndex: number) => void;
  improvingBullet?: string | null;
  bulletAiSuggestionFor?: (expIndex: number, bulletIndex: number) => BulletSuggestion | undefined;
  onAcceptBulletAi?: (expIndex: number, bulletIndex: number) => void;
  onRejectBulletAi?: (expIndex: number, bulletIndex: number) => void;
  onImproveProjectBullet?: (projectIndex: number, bulletIndex: number) => void;
  improvingProjectBullet?: string | null;
  projectBulletAiSuggestionFor?: (projectIndex: number, bulletIndex: number) => BulletSuggestion | undefined;
  onAcceptProjectBulletAi?: (projectIndex: number, bulletIndex: number) => void;
  onRejectProjectBulletAi?: (projectIndex: number, bulletIndex: number) => void;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 10000);
    return () => window.clearInterval(t);
  }, []);

  const sectionToggle = (id: string) =>
    onToggleSection ? (
      <button
        type="button"
        onClick={() => onToggleSection(id)}
        aria-pressed={hiddenSections.includes(id)}
        aria-label={hiddenSections.includes(id) ? `Show ${id} section` : `Hide ${id} section`}
        title={hiddenSections.includes(id) ? "Show section" : "Hide section"}
        className={`rounded p-1 ${hiddenSections.includes(id) ? "text-ink-soft hover:text-ink" : "text-accent hover:bg-accent-soft"}`}
      >
        {hiddenSections.includes(id) ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    ) : undefined;

  return (
    <div className="space-y-7">
      <p className="flex items-center gap-1.5 text-[11px] text-ink-soft">
        <span key={savedAt ?? 0} className="autosave-pop">
          <Check size={12} className="text-accent" />
        </span>
        Saved locally · {savedAt ? formatSaved(savedAt, now) : "just now"}
      </p>

      <Group title="Identity">
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="field-label" htmlFor="full-name">
              Full name
            </label>
            <input
              id="full-name"
              className="field-input"
              value={resume.name}
              onChange={(e) => onPatch({ name: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <label className="field-label" htmlFor="headline">
              Headline
            </label>
            <input
              id="headline"
              className="field-input"
              value={resume.title}
              onChange={(e) => onPatch({ title: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              className="field-input"
              value={resume.email}
              onChange={(e) => onPatch({ email: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="phone">
              Phone
            </label>
            <input
              id="phone"
              className="field-input"
              value={resume.phone}
              onChange={(e) => onPatch({ phone: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="location">
              Location
            </label>
            <input
              id="location"
              className="field-input"
              value={resume.location}
              onChange={(e) => onPatch({ location: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="linkedin">
              LinkedIn
            </label>
            <input
              id="linkedin"
              className="field-input"
              value={resume.linkedin}
              onChange={(e) => onPatch({ linkedin: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="github">
              GitHub
            </label>
            <input
              id="github"
              className="field-input"
              value={resume.github}
              onChange={(e) => onPatch({ github: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="website">
              Website / portfolio
            </label>
            <input
              id="website"
              className="field-input"
              value={resume.website}
              onChange={(e) => onPatch({ website: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <label className="field-label" htmlFor="other-links">
              Other links (one per line)
            </label>
            <textarea
              id="other-links"
              className="field-input"
              rows={3}
              value={(resume.links ?? []).join("\n")}
              onChange={(e) =>
                onPatch({
                  links: e.target.value
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
        </div>
      </Group>

      <Group title="Summary">
        <textarea
          rows={3}
          aria-label="Professional summary"
          className="field-input"
          value={resume.summary}
          onChange={(e) => onPatch({ summary: e.target.value })}
        />
        {summarySuggestion && !summaryDecided && (
          <SuggestionCard
            s={{
              exp_index: -1,
              bullet_index: -1,
              original: resume.summary,
              suggested: summarySuggestion,
              reason: "Summary rewrite grounded in your existing resume — review before applying.",
              keywords: [],
              safety: "ok",
              safety_notes: [],
            }}
            onAccept={onAcceptSummary}
            onReject={onRejectSummary}
          />
        )}
      </Group>

      <Group
        title="Skills"
        action={sectionToggle("skills")}
      >
        <label className="field-label" htmlFor="skills">
          Comma separated
        </label>
        <textarea
          id="skills"
          rows={2}
          className="field-input"
          value={resume.skills.join(", ")}
          onChange={(e) =>
            onPatch({
              skills: e.target.value
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        />
        <p className="text-[11px] text-ink-soft">
          Plain text only. These are the skills the safety net treats as yours.
        </p>
      </Group>

      <Group
        title="Experience"
        action={
          <div className="flex items-center gap-1">
            {sectionToggle("experience")}
            <button type="button" onClick={onAddExperience} className="btn-quiet flex items-center gap-1 text-[12px]">
              <Plus size={13} /> Add role
            </button>
          </div>
        }
      >
        {resume.experience.length === 0 && (
          <EmptyState icon={Briefcase}>No roles yet. Add one, or import a resume.</EmptyState>
        )}

        {resume.experience.map((exp, ei) => {
          const hidden = new Set(exp.hidden_bullets ?? []);
          return (
            <div key={exp.id} className="rounded-xl border border-line bg-white p-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  aria-label="Role"
                  className="field-input col-span-2"
                  placeholder="Role"
                  value={exp.role}
                  onChange={(e) => onPatchExperience(exp.id, { role: e.target.value })}
                />
                <input
                  aria-label="Company"
                  className="field-input"
                  placeholder="Company"
                  value={exp.company}
                  onChange={(e) => onPatchExperience(exp.id, { company: e.target.value })}
                />
                <input
                  aria-label="Location"
                  className="field-input"
                  placeholder="Location"
                  value={exp.location}
                  onChange={(e) => onPatchExperience(exp.id, { location: e.target.value })}
                />
                <input
                  aria-label="Start date"
                  className="field-input"
                  placeholder="Start (Jan 2022)"
                  value={exp.start}
                  onChange={(e) => onPatchExperience(exp.id, { start: e.target.value })}
                />
                <input
                  aria-label="End date"
                  className="field-input"
                  placeholder="End (Present)"
                  value={exp.end}
                  onChange={(e) => onPatchExperience(exp.id, { end: e.target.value })}
                />
              </div>

              <div className="mt-3 space-y-2">
                {exp.bullets.map((bullet, bi) => {
                  const isHidden = hidden.has(bi);
                  const suggestion = isHidden ? undefined : suggestionFor(ei, bi);
                  return (
                    <div
                      key={bi}
                      className={`rounded-lg border p-2 ${isHidden ? "border-dashed border-line bg-paper" : "border-transparent"}`}
                    >
                      <div className="flex items-start gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleBullet(exp.id, bi)}
                          aria-pressed={!isHidden}
                          aria-label={isHidden ? "Show bullet on this version" : "Hide bullet from this version"}
                          title={isHidden ? "Show on this version" : "Hide from this version"}
                          className={`mt-1 rounded p-1 ${isHidden ? "text-ink-soft hover:text-ink" : "text-accent hover:bg-accent-soft"}`}
                        >
                          {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                        <textarea
                          rows={2}
                          aria-label={`Bullet ${bi + 1}`}
                          className={`field-input flex-1 ${isHidden ? "opacity-60" : ""}`}
                          value={bullet}
                          onChange={(e) =>
                            onPatchExperience(exp.id, {
                              bullets: exp.bullets.map((b, i) => (i === bi ? e.target.value : b)),
                            })
                          }
                        />
                        {onImproveBullet && !isHidden && (
                          <button
                            type="button"
                            onClick={() => onImproveBullet(ei, bi)}
                            disabled={improvingBullet === `${ei}:${bi}`}
                            aria-label="Improve this bullet with AI"
                            title="Improve this bullet"
                            className="mt-1 rounded p-1 text-ink-soft hover:text-accent disabled:opacity-50"
                          >
                            {improvingBullet === `${ei}:${bi}` ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Wand2 size={14} />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveBullet(exp.id, bi)}
                          aria-label="Remove bullet"
                          className="mt-1 rounded p-1 text-ink-soft hover:text-danger"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      {isHidden && (
                        <p className="ml-7 mt-1 text-[10.5px] text-ink-soft">
                          Hidden from this version — still saved in your master resume.
                        </p>
                      )}
                      {suggestion && (
                        <div className="ml-7 mt-2">
                          <SuggestionCard
                            s={suggestion}
                            onAccept={() => onAcceptSuggestion(suggestion)}
                            onReject={() => onRejectSuggestion(ei, bi)}
                          />
                        </div>
                      )}
                      {!isHidden && bulletAiSuggestionFor?.(ei, bi) && (
                        <div className="ml-7 mt-2">
                          <SuggestionCard
                            s={bulletAiSuggestionFor(ei, bi)!}
                            onAccept={() => onAcceptBulletAi?.(ei, bi)}
                            onReject={() => onRejectBulletAi?.(ei, bi)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onAddBullet(exp.id)}
                  className="btn-quiet flex items-center gap-1 text-[12px]"
                >
                  <Plus size={13} /> Bullet
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveExperience(exp.id)}
                  className="flex items-center gap-1 text-[12px] font-semibold text-danger hover:underline"
                >
                  <Trash2 size={13} /> Remove role
                </button>
              </div>
            </div>
          );
        })}
      </Group>

      <Group
        title="Education"
        action={
          <div className="flex items-center gap-1">
            {sectionToggle("education")}
            <button type="button" onClick={onAddEducation} className="btn-quiet flex items-center gap-1 text-[12px]">
              <Plus size={13} /> Add
            </button>
          </div>
        }
      >
        {resume.education.length === 0 && (
          <EmptyState icon={GraduationCap}>No education entries yet.</EmptyState>
        )}

        {resume.education.map((edu) => (
          <div key={edu.id} className="rounded-xl border border-line bg-white p-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                aria-label="School"
                className="field-input col-span-2"
                placeholder="School"
                value={edu.school}
                onChange={(e) => onPatchEducation(edu.id, { school: e.target.value })}
              />
              <input
                aria-label="Degree"
                className="field-input col-span-2"
                placeholder="Degree (Bachelor of Computer Applications)"
                value={edu.degree}
                onChange={(e) => onPatchEducation(edu.id, { degree: e.target.value })}
              />
              <input
                aria-label="Field of study"
                className="field-input col-span-2"
                placeholder="Field"
                value={edu.field}
                onChange={(e) => onPatchEducation(edu.id, { field: e.target.value })}
              />
              <input
                aria-label="Education start date"
                className="field-input"
                placeholder="Start"
                value={edu.start}
                onChange={(e) => onPatchEducation(edu.id, { start: e.target.value })}
              />
              <input
                aria-label="Education end date"
                className="field-input"
                placeholder="End"
                value={edu.end}
                onChange={(e) => onPatchEducation(edu.id, { end: e.target.value })}
              />
              <input
                aria-label="Education notes"
                className="field-input col-span-2"
                placeholder="Notes (honors, GPA…)"
                value={edu.notes}
                onChange={(e) => onPatchEducation(edu.id, { notes: e.target.value })}
              />
            </div>
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => onRemoveEducation(edu.id)}
                className="flex items-center gap-1 text-[12px] font-semibold text-danger hover:underline"
              >
                <Trash2 size={13} /> Remove
              </button>
            </div>
          </div>
        ))}
      </Group>

      <Group
        title="Projects"
        action={
          <div className="flex items-center gap-1">
            {sectionToggle("projects")}
            <button type="button" onClick={onAddProject} className="btn-quiet flex items-center gap-1 text-[12px]">
              <Plus size={13} /> Add
            </button>
          </div>
        }
      >
        {resume.projects.length === 0 && (
          <EmptyState icon={FolderKanban}>No projects yet. Add one to show what you built.</EmptyState>
        )}

        {resume.projects.map((proj, pi) => {
          const hidden = new Set(proj.hidden_bullets ?? []);
          return (
            <div key={proj.id} className="rounded-xl border border-line bg-white p-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  aria-label="Project name"
                  className="field-input col-span-2"
                  placeholder="Project name"
                  value={proj.name}
                  onChange={(e) => onPatchProject(proj.id, { name: e.target.value })}
                />
                <input
                  aria-label="Project link"
                  className="field-input col-span-2"
                  placeholder="Link (optional)"
                  value={proj.link}
                  onChange={(e) => onPatchProject(proj.id, { link: e.target.value })}
                />
                <textarea
                  rows={2}
                  aria-label="Project description"
                  className="field-input col-span-2"
                  placeholder="Short description"
                  value={proj.description}
                  onChange={(e) => onPatchProject(proj.id, { description: e.target.value })}
                />
              </div>

              <div className="mt-3 space-y-2">
                {proj.bullets.map((bullet, bi) => {
                  const isHidden = hidden.has(bi);
                  return (
                    <div
                      key={bi}
                      className={`rounded-lg border p-2 ${isHidden ? "border-dashed border-line bg-paper" : "border-transparent"}`}
                    >
                      <div className="flex items-start gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleProjectBullet(proj.id, bi)}
                          aria-pressed={!isHidden}
                          aria-label={isHidden ? "Show bullet" : "Hide bullet"}
                          title={isHidden ? "Show on this version" : "Hide from this version"}
                          className={`mt-1 rounded p-1 ${isHidden ? "text-ink-soft hover:text-ink" : "text-accent hover:bg-accent-soft"}`}
                        >
                          {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                        <textarea
                          rows={2}
                          aria-label={`Project bullet ${bi + 1}`}
                          className={`field-input flex-1 ${isHidden ? "opacity-60" : ""}`}
                          value={bullet}
                          onChange={(e) =>
                            onPatchProject(proj.id, {
                              bullets: proj.bullets.map((b, i) => (i === bi ? e.target.value : b)),
                            })
                          }
                        />
                        {onImproveProjectBullet && !isHidden && (
                          <button
                            type="button"
                            onClick={() => onImproveProjectBullet(pi, bi)}
                            disabled={improvingProjectBullet === `${pi}:${bi}`}
                            aria-label="Improve this bullet with AI"
                            title="Improve this bullet"
                            className="mt-1 rounded p-1 text-ink-soft hover:text-accent disabled:opacity-50"
                          >
                            {improvingProjectBullet === `${pi}:${bi}` ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Wand2 size={14} />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveProjectBullet(proj.id, bi)}
                          aria-label="Remove bullet"
                          className="mt-1 rounded p-1 text-ink-soft hover:text-danger"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      {isHidden && (
                        <p className="ml-7 mt-1 text-[10.5px] text-ink-soft">
                          Hidden from this version — still saved in your master resume.
                        </p>
                      )}
                      {!isHidden && projectBulletAiSuggestionFor?.(pi, bi) && (
                        <div className="ml-7 mt-2">
                          <SuggestionCard
                            s={projectBulletAiSuggestionFor(pi, bi)!}
                            onAccept={() => onAcceptProjectBulletAi?.(pi, bi)}
                            onReject={() => onRejectProjectBulletAi?.(pi, bi)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onAddProjectBullet(proj.id)}
                  className="btn-quiet flex items-center gap-1 text-[12px]"
                >
                  <Plus size={13} /> Bullet
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveProject(proj.id)}
                  className="flex items-center gap-1 text-[12px] font-semibold text-danger hover:underline"
                >
                  <Trash2 size={13} /> Remove project
                </button>
              </div>
            </div>
          );
        })}
      </Group>

      <Group
        title="Certifications"
        action={
          <div className="flex items-center gap-1">
            {sectionToggle("certifications")}
            <button type="button" onClick={onAddCertification} className="btn-quiet flex items-center gap-1 text-[12px]">
              <Plus size={13} /> Add
            </button>
          </div>
        }
      >
        {resume.certifications.length === 0 && (
          <EmptyState icon={Award}>No certifications yet.</EmptyState>
        )}

        {resume.certifications.map((cert) => (
          <div key={cert.id} className="rounded-xl border border-line bg-white p-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                aria-label="Certificate name"
                className="field-input col-span-2"
                placeholder="Certificate / course name"
                value={cert.name}
                onChange={(e) => onPatchCertification(cert.id, { name: e.target.value })}
              />
              <input
                aria-label="Issuer"
                className="field-input"
                placeholder="Issuer"
                value={cert.issuer}
                onChange={(e) => onPatchCertification(cert.id, { issuer: e.target.value })}
              />
              <input
                aria-label="Date"
                className="field-input"
                placeholder="Date (2024)"
                value={cert.date}
                onChange={(e) => onPatchCertification(cert.id, { date: e.target.value })}
              />
              <input
                aria-label="Certificate link"
                className="field-input col-span-2"
                placeholder="Link (optional)"
                value={cert.link}
                onChange={(e) => onPatchCertification(cert.id, { link: e.target.value })}
              />
              <input
                aria-label="Certificate notes"
                className="field-input col-span-2"
                placeholder="Notes"
                value={cert.notes}
                onChange={(e) => onPatchCertification(cert.id, { notes: e.target.value })}
              />
            </div>
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => onRemoveCertification(cert.id)}
                className="flex items-center gap-1 text-[12px] font-semibold text-danger hover:underline"
              >
                <Trash2 size={13} /> Remove
              </button>
            </div>
          </div>
        ))}
      </Group>

      <Group
        title="Achievements"
        action={sectionToggle("achievements")}
      >
        <label className="field-label" htmlFor="achievements">
          One per line
        </label>
        <textarea
          id="achievements"
          rows={3}
          className="field-input"
          value={resume.achievements.join("\n")}
          onChange={(e) =>
            onPatch({
              achievements: e.target.value
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        />
        <p className="text-[11px] text-ink-soft">
          Awards, honours, notable results. One per line.
        </p>
      </Group>

      <Group
        title="Custom sections"
        action={
          <button type="button" onClick={onAddCustomSection} className="btn-quiet flex items-center gap-1 text-[12px]">
            <Plus size={13} /> Add section
          </button>
        }
      >
        {resume.customSections.length === 0 && (
          <EmptyState icon={LayoutList}>
            Create your own section (e.g. Volunteer work, Publications, Languages).
          </EmptyState>
        )}

        {resume.customSections.map((sec) => (
          <div key={sec.id} className="rounded-xl border border-line bg-white p-3">
            <div className="flex items-center gap-2">
              <input
                aria-label="Section title"
                className="field-input flex-1"
                placeholder="Section title"
                value={sec.title}
                onChange={(e) => onPatchCustomSection(sec.id, { title: e.target.value })}
              />
              <button
                type="button"
                onClick={() =>
                  onPatchCustomSection(sec.id, { hidden: !sec.hidden })
                }
                aria-pressed={!sec.hidden}
                aria-label={sec.hidden ? "Show section" : "Hide section"}
                title={sec.hidden ? "Show section" : "Hide section"}
                className={`rounded p-1 ${sec.hidden ? "text-ink-soft hover:text-ink" : "text-accent hover:bg-accent-soft"}`}
              >
                {sec.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button
                type="button"
                onClick={() => onRemoveCustomSection(sec.id)}
                aria-label="Remove section"
                className="rounded p-1 text-ink-soft hover:text-danger"
              >
                <Trash2 size={13} />
              </button>
            </div>
            <label className="field-label mt-2" htmlFor={`custom-${sec.id}`}>
              One item per line
            </label>
            <textarea
              id={`custom-${sec.id}`}
              rows={3}
              className="field-input"
              value={sec.items.join("\n")}
              onChange={(e) =>
                onPatchCustomSection(sec.id, {
                  items: e.target.value
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
        ))}
      </Group>
    </div>
  );
}