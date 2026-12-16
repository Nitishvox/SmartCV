import { SAMPLE_RESUME, uid, type Certification, type CustomSection, type Education, type Experience, type Project, type Resume } from "./types";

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

function normalizeProject(p: Partial<Project>): Project {
  return {
    id: p.id || uid(),
    name: p.name ?? "",
    link: p.link ?? "",
    description: p.description ?? "",
    bullets: Array.isArray(p.bullets) ? p.bullets.map((b) => (typeof b === "string" ? b : "")) : [],
    hidden_bullets: Array.isArray(p.hidden_bullets)
      ? p.hidden_bullets.filter((i): i is number => Number.isInteger(i) && i >= 0)
      : [],
  };
}

function normalizeCertification(c: Partial<Certification>): Certification {
  return {
    id: c.id || uid(),
    name: c.name ?? "",
    issuer: c.issuer ?? "",
    date: c.date ?? "",
    link: c.link ?? "",
    notes: c.notes ?? "",
  };
}

function normalizeCustomSection(s: Partial<CustomSection>): CustomSection {
  return {
    id: s.id || uid(),
    title: s.title ?? "",
    items: Array.isArray(s.items) ? s.items.map((i) => (typeof i === "string" ? i : "")) : [],
    hidden: Boolean(s.hidden),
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
    github: base.github ?? "",
    website: base.website ?? "",
    links: Array.isArray(base.links) ? base.links.filter((s): s is string => typeof s === "string") : [],
    summary: base.summary ?? "",
    skills: Array.isArray(base.skills)
      ? base.skills.filter((s): s is string => typeof s === "string")
      : [],
    experience: Array.isArray(base.experience) ? base.experience.map(normalizeExperience) : [],
    education: Array.isArray(base.education) ? base.education.map(normalizeEducation) : [],
    projects: Array.isArray(base.projects) ? base.projects.map(normalizeProject) : [],
    certifications: Array.isArray(base.certifications) ? base.certifications.map(normalizeCertification) : [],
    achievements: Array.isArray(base.achievements)
      ? base.achievements.filter((s): s is string => typeof s === "string")
      : [],
    customSections: Array.isArray(base.customSections) ? base.customSections.map(normalizeCustomSection) : [],
  };
}

export function visibleBullets(exp: Experience): string[] {
  const hidden = new Set(exp.hidden_bullets ?? []);
  return exp.bullets.filter((b, i) => !hidden.has(i) && b.trim().length > 0);
}

export function visibleProjectBullets(p: Project): string[] {
  const hidden = new Set(p.hidden_bullets ?? []);
  return p.bullets.filter((b, i) => !hidden.has(i) && b.trim().length > 0);
}

export function toggleBulletAtProject(p: Project, index: number): Project {
  const hidden = new Set(p.hidden_bullets ?? []);
  if (hidden.has(index)) hidden.delete(index);
  else hidden.add(index);
  return { ...p, hidden_bullets: [...hidden].sort((a, b) => a - b) };
}

export function removeBulletAtProject(p: Project, index: number): Project {
  const hidden = new Set(p.hidden_bullets ?? []);
  const bullets = p.bullets.filter((_, i) => i !== index);
  const remapped = [...hidden]
    .filter((i) => i !== index)
    .map((i) => (i > index ? i - 1 : i));
  return { ...p, bullets, hidden_bullets: remapped.sort((a, b) => a - b) };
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
    github: "",
    website: "",
    links: [],
    summary: "",
    skills: [],
    experience: [],
    education: [],
    projects: [],
    certifications: [],
    achievements: [],
    customSections: [],
  };
}

export function sampleResume(): Resume {
  return normalizeResume(SAMPLE_RESUME);
}

/** Trim a resume so it fits on roughly one A4 page.
 *  Keeps the most important content and drops the rest. */
export function trimToOnePage(r: Resume): Resume {
  const trimText = (s: string, max: number) =>
    s.length <= max ? s : s.slice(0, max).replace(/\s+\S*$/, "") + "…";
  return {
    ...r,
    summary: trimText(r.summary, 260),
    skills: r.skills.slice(0, 12),
    experience: r.experience.map((e) => ({
      ...e,
      bullets: e.bullets.slice(0, 3),
      hidden_bullets: [],
    })),
    projects: r.projects.map((p) => ({
      ...p,
      bullets: p.bullets.slice(0, 3),
      hidden_bullets: [],
    })),
    achievements: r.achievements.slice(0, 6),
    customSections: r.customSections.map((s) => ({ ...s, items: s.items.slice(0, 5) })),
  };
}
