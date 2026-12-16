import type { DesignSettings } from "./templates";
import type {
  AIBuilderMessage,
  AIBuilderResult,
  AICommandResult,
  AgentResult,
  CoverLetterResult,
  ImportResult,
  LatexExport,
  Resume,
} from "./types";

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null)) as { detail?: string } | null;
    throw new Error(detail?.detail ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export interface PdfPayload {
  resume: Resume;
  layout: string;
  accent: string;
  soft: string;
  heading: string;
  font: string;
  density: string;
  section_order: string[];
  hidden_sections: string[];
}

export const api = {
  tailor: (resume: Resume, jd: string, model: string, key?: string) =>
    post<AgentResult>("/api/tailor", {
      resume,
      job_description: jd,
      model,
      groq_api_key: key || null,
    }),

  score: (resume: Resume, jd?: string) =>
    post<AgentResult>("/api/score", { resume, job_description: jd || null }),

  coverLetter: (resume: Resume, jd: string, model: string, key?: string) =>
    post<CoverLetterResult>("/api/cover-letter", {
      resume,
      job_description: jd,
      model,
      groq_api_key: key || null,
    }),

  fetchJd: (url: string) => post<{ text: string }>("/api/fetch-jd", { url }),

  exportLatex: (resume: Resume, design?: DesignSettings) =>
    post<LatexExport>("/api/export-latex", {
      resume,
      density: design?.density ?? "normal",
      hidden_sections: design?.hiddenSections ?? [],
    }),

  /** Build a real A4 .pdf file on the server and return it as a blob. */
  exportPdf: async (payload: PdfPayload): Promise<{ blob: Blob; filename: string }> => {
    const res = await fetch(`${BASE}/api/export-pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const detail = (await res.json().catch(() => null)) as { detail?: string } | null;
      throw new Error(detail?.detail ?? `Request failed (${res.status})`);
    }
    const disposition = res.headers.get("Content-Disposition") ?? "";
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    return { blob: await res.blob(), filename: match?.[1] ?? "smartcv-resume.pdf" };
  },

  aiBuilder: (
    resume: Resume,
    jd: string,
    messages: AIBuilderMessage[],
    design: DesignSettings,
    model: string,
    key?: string,
  ) =>
    post<AIBuilderResult>("/api/ai-builder", {
      resume,
      job_description: jd,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      design: {
        section_order: design.sectionOrder,
        hidden_sections: design.hiddenSections,
        density: design.density,
        font: design.font,
        heading: design.heading,
        accent: design.accent,
      },
      model,
      groq_api_key: key || null,
    }),

  aiCommand: (
    resume: Resume,
    command: string,
    jd: string,
    design: DesignSettings,
    model: string,
    key?: string,
  ) =>
    post<AICommandResult>("/api/ai-command", {
      resume,
      command,
      job_description: jd,
      design: {
        section_order: design.sectionOrder,
        hidden_sections: design.hiddenSections,
        density: design.density,
        font: design.font,
        heading: design.heading,
        accent: design.accent,
      },
      model,
      groq_api_key: key || null,
    }),

  importText: (text: string, model: string, key?: string) =>
    post<ImportResult>("/api/import-text", { text, model, groq_api_key: key || null }),

  parsePdf: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${BASE}/api/parse-pdf`, { method: "POST", body: fd });
    if (!res.ok) {
      const detail = (await res.json().catch(() => null)) as { detail?: string } | null;
      throw new Error(detail?.detail ?? "PDF parse failed");
    }
    return res.json() as Promise<{ text: string; pages: number }>;
  },

  health: () => fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false),
};
