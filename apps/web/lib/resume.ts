import { SAMPLE_RESUME, uid, type Education, type Experience, type Resume } from "./types";

function normalizeExperience(e: Partial<Experience>): Experience {
  return {
    id: e.id || uid(),
    role: e.role ?? "",
    company: e.company ?? "",
    location: e.location ?? "",
    start: e.start ?? "",
    end: e.end ?? "",
    bullets: Array.isArray(e.bullets) ? e.bullets.map((b) => (typeof b === "string" ? b : "")) : [],
    hidden_bullets: Array.isArray(e.hidden_bullets)
      ? e.hidden_bullets.filter((i): i is number => Number.isInteger(i) && i >= 0)
      : [],
  };
}

function normalizeEducation(e: Partial<Education>): Education {
  return {
    id: e.id || uid(),
    school: e.school ?? "",
    degree: e.degree ?? "",
    field: e.field ?? "",
    start: e.start ?? "",
    end: e.end ?? "",
    notes: e.notes ?? "",
  };
}

/** Make saved or imported data safe to render, including older resumes without hidden_bullets. */
export function normalizeResume(input: Partial<Resume> | null | undefined): Resume {
  const base = input ?? {};
  return {
    name: base.name ?? "",
    title: base.title ?? "",
    email: base.email ?? "",
    phone: base.phone ?? "",
    location: base.location ?? "",
    linkedin: base.linkedin ?? "",
    summary: base.summary ?? "",
    skills: Array.isArray(base.skills)
      ? base.skills.filter((s): s is string => typeof s === "string")
      : [],
    experience: Array.isArray(base.experience) ? base.experience.map(normalizeExperience) : [],
    education: Array.isArray(base.education) ? base.education.map(normalizeEducation) : [],
  };
}

export function visibleBullets(exp: Experience): string[] {
  const hidden = new Set(exp.hidden_bullets ?? []);
  return exp.bullets.filter((b, i) => !hidden.has(i) && b.trim().length > 0);
}

export function toggleBulletAt(exp: Experience, index: number): Experience {
  const hidden = new Set(exp.hidden_bullets ?? []);
  if (hidden.has(index)) hidden.delete(index);
  else hidden.add(index);
  return { ...exp, hidden_bullets: [...hidden].sort((a, b) => a - b) };
}

export function removeBulletAt(exp: Experience, index: number): Experience {
  const hidden = new Set(exp.hidden_bullets ?? []);
  const bullets = exp.bullets.filter((_, i) => i !== index);
  const remapped = [...hidden]
    .filter((i) => i !== index)
    .map((i) => (i > index ? i - 1 : i));
  return { ...exp, bullets, hidden_bullets: remapped.sort((a, b) => a - b) };
}

export function emptyResume(): Resume {
  return {
    name: "",
    title: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    summary: "",
    skills: [],
    experience: [],
    education: [],
  };
}

export function sampleResume(): Resume {
  return normalizeResume(SAMPLE_RESUME);
}
