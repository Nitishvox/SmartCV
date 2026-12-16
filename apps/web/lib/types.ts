export interface Experience {
  id: string;
  role: string;
  company: string;
  location: string;
  start: string;
  end: string;
  bullets: string[];
  /** Indices of master-resume bullets hidden from the current tailored version. */
  hidden_bullets: number[];
}

export interface Education {
  id: string;
  school: string;
  degree: string;
  field: string;
  start: string;
  end: string;
  notes: string;
}

export interface Project {
  id: string;
  name: string;
  link: string;
  description: string;
  bullets: string[];
  /** Indices of master-resume bullets hidden from the current tailored version. */
  hidden_bullets: number[];
}

export interface Certification {
  id: string;
  name: string;
  issuer: string;
  date: string;
  link: string;
  notes: string;
}

export interface CustomSection {
  id: string;
  title: string;
  /** Free-form lines (rendered as bullets). */
  items: string[];
  /** Hide the whole section from the rendered resume. */
  hidden: boolean;
}

export interface Resume {
  name: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  website: string;
  links: string[];
  summary: string;
  skills: string[];
  experience: Experience[];
  education: Education[];
  projects: Project[];
  certifications: Certification[];
  /** Short achievement lines (awards, honours, notable results). */
  achievements: string[];
  /** User-created sections with their own title and bullet list. */
  customSections: CustomSection[];
}

export interface BulletSuggestion {
  exp_index: number;
  bullet_index: number;
  original: string;
  suggested: string;
  reason: string;
  keywords: string[];
  safety: "ok" | "flagged";
  safety_notes: string[];
}

export interface ScoreBreakdown {
  label: string;
  score: number;
  max: number;
  weight: number;
  detail: string;
}

export interface AgentResult {
  suggestions: BulletSuggestion[];
  summary_suggestion: string | null;
  matched_keywords: string[];
  missing_keywords: string[];
  jd_title: string;
  jd_skills: string[];
  jd_required_skills: string[];
  jd_preferred_skills: string[];
  jd_seniority: string;
  jd_years: number | null;
  format_score: number;
  match_score: number | null;
  format_breakdown: ScoreBreakdown[];
  match_breakdown: ScoreBreakdown[];
  extracted_text: string;
  agent_mode: "groq" | "local-fallback";
  steps: string[];
  warnings: string[];
}

export interface CoverLetterResult {
  text: string;
  mode: "groq" | "local-fallback";
  warnings: string[];
}

export interface ImportResult {
  resume: Resume;
  mode: "groq" | "local-fallback";
  warnings: string[];
}

export interface LatexExport {
  tex: string;
  filename: string;
  warnings: string[];
}

export interface AIBuilderMessage {
  role: "user" | "assistant";
  content: string;
  /** Reviewable edits proposed by this assistant message. */
  actions?: AICommandAction[];
  /** Undefined while the user has not answered yes or no. */
  decided?: "accepted" | "rejected";
}

export interface AIBuilderResult {
  reply: string;
  questions: string[];
  actions: AICommandAction[];
  mode: "groq" | "local-fallback";
  warnings: string[];
}

export type AICommandKind =
  | "summary"
  | "title"
  | "contact"
  | "skills"
  | "bullet"
  | "section_order"
  | "hidden_sections"
  | "density"
  | "font"
  | "heading"
  | "accent";

export interface AICommandAction {
  kind: AICommandKind;
  label: string;
  text: string;
  field: string;
  items: string[];
  exp_index: number;
  project_index: number;
  bullet_index: number;
  order: string[];
  hidden: string[];
  value: string;
  flagged: boolean;
  notes: string[];
}

export interface AICommandResult {
  reply: string;
  actions: AICommandAction[];
  mode: "groq" | "local-fallback";
  warnings: string[];
}

export const GROQ_MODELS = [
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
];

export const DEFAULT_MODEL = GROQ_MODELS[0];

export const uid = () => Math.random().toString(36).slice(2, 10);

export const SAMPLE_RESUME: Resume = {
  name: "Alex Rivera",
  title: "Backend Engineer",
  email: "alex.rivera@email.com",
  phone: "(555) 014-2200",
  location: "Austin, TX",
  linkedin: "linkedin.com/in/alexrivera",
  github: "github.com/alexrivera",
  website: "alexrivera.dev",
  links: [],
  summary:
    "Backend engineer with 4 years building Python APIs and data pipelines for SaaS products. Comfortable owning services end to end, from database schema to deployment.",
  skills: ["Python", "FastAPI", "PostgreSQL", "Docker", "REST APIs", "Git", "SQL", "Redis"],
  experience: [
    {
      id: uid(),
      role: "Backend Engineer",
      company: "Northwind Labs",
      location: "Austin, TX",
      start: "Jan 2022",
      end: "Present",
      bullets: [
        "Built REST APIs in Python for an internal analytics tool used by the support team",
        "Helped with database migrations and wrote SQL queries to fix slow reports",
        "Worked on Docker setup so services run the same on every developer laptop",
      ],
      hidden_bullets: [],
    },
    {
      id: uid(),
      role: "Junior Developer",
      company: "Brightpath Studio",
      location: "Remote",
      start: "Jun 2020",
      end: "Dec 2021",
      bullets: [
        "Made small features in Flask apps and fixed bugs reported by QA",
        "Responsible for writing tests for new endpoints",
      ],
      hidden_bullets: [],
    },
  ],
  education: [
    {
      id: uid(),
      school: "University of Texas at Austin",
      degree: "B.S.",
      field: "Computer Science",
      start: "2016",
      end: "2020",
      notes: "Graduated with honors.",
    },
  ],
  projects: [],
  certifications: [],
  achievements: [],
  customSections: [],
};

export const SAMPLE_JD = `Senior Backend Engineer — Data Platform

We are hiring a Senior Backend Engineer to own services in our data platform.

Responsibilities:
- Design and build REST API services in Python (FastAPI preferred)
- Work with PostgreSQL and Redis in production
- Ship with Docker and Kubernetes on AWS
- Add automated testing with pytest and clean CI/CD pipelines
- Collaborate in an Agile team with strong code review practices

Requirements:
- 4+ years of Python experience
- Production experience with FastAPI, PostgreSQL, Docker, Kubernetes
- Familiarity with AWS, Redis, CI/CD, and unit testing
- Strong communication and problem solving skills`;