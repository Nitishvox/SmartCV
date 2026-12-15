"use client";

import { Eye, EyeOff, Plus, Trash2, X } from "lucide-react";
import { SuggestionCard } from "@/components/SuggestionCard";
import type { BulletSuggestion, Education, Experience, Resume } from "@/lib/types";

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
  suggestionFor,
  onAcceptSuggestion,
  onRejectSuggestion,
  summarySuggestion,
  summaryDecided,
  onAcceptSummary,
  onRejectSummary,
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
  suggestionFor: (expIndex: number, bulletIndex: number) => BulletSuggestion | undefined;
  onAcceptSuggestion: (s: BulletSuggestion) => void;
  onRejectSuggestion: (expIndex: number, bulletIndex: number) => void;
  summarySuggestion: string | null;
  summaryDecided: boolean;
  onAcceptSummary: () => void;
  onRejectSummary: () => void;
}) {
  return (
    <div className="space-y-7">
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

      <Group title="Skills">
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
          <button type="button" onClick={onAddExperience} className="btn-quiet flex items-center gap-1 text-[12px]">
            <Plus size={13} /> Add role
          </button>
        }
      >
        {resume.experience.length === 0 && (
          <p className="rounded-lg border border-dashed border-line bg-paper p-3 text-[12px] text-ink-soft">
            No roles yet. Add one, or import a resume.
          </p>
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
          <button type="button" onClick={onAddEducation} className="btn-quiet flex items-center gap-1 text-[12px]">
            <Plus size={13} /> Add
          </button>
        }
      >
        {resume.education.length === 0 && (
          <p className="rounded-lg border border-dashed border-line bg-paper p-3 text-[12px] text-ink-soft">
            No education entries yet.
          </p>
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
                className="field-input"
                placeholder="Degree (B.S.)"
                value={edu.degree}
                onChange={(e) => onPatchEducation(edu.id, { degree: e.target.value })}
              />
              <input
                aria-label="Field of study"
                className="field-input"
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
    </div>
  );
}
