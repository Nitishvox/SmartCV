"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  Eye,
  FileCode2,
  Gauge,
  LayoutTemplate,
  Loader2,
  Mail,
  MessagesSquare,
  PenLine,
  Settings2,
  Redo2,
  Undo2,
  Upload,
  Wand2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ResumeCanvas, resolveCanvasStyle } from "@/components/ResumeCanvas";
import { AIBuilderPanel } from "@/components/builder/AIBuilderPanel";
import { CommandBar } from "@/components/builder/CommandBar";
import { ContentPanel } from "@/components/builder/ContentPanel";
import { CoverLetterPanel } from "@/components/builder/CoverLetterPanel";
import { DesignPanel } from "@/components/builder/DesignPanel";
import { ImportPanel } from "@/components/builder/ImportPanel";
import { OverleafPanel } from "@/components/builder/OverleafPanel";
import { ScoresPanel } from "@/components/builder/ScoresPanel";
import { SettingsPanel } from "@/components/builder/SettingsPanel";
import { TabNav, type TabItem } from "@/components/builder/TabNav";
import { TailorPanel } from "@/components/builder/TailorPanel";
import { api } from "@/lib/api";
import { emptyResume, normalizeResume, removeBulletAt, removeBulletAtProject, sampleResume, toggleBulletAt, toggleBulletAtProject, trimToOnePage } from "@/lib/resume";
import {
  DEFAULT_DESIGN,
  DEFAULT_TEMPLATE_ID,
  getTemplate,
  normalizeDesign,
  resolveTemplateId,
  type Density,
  type DesignSettings,
  type SectionId,
} from "@/lib/templates";
import {
  DEFAULT_MODEL,
  GROQ_MODELS,
  SAMPLE_JD,
  uid,
  type AIBuilderMessage,
  type AICommandAction,
  type AICommandResult,
  type AgentResult,
  type BulletSuggestion,
  type CoverLetterResult,
  type Certification,
  type CustomSection,
  type Education,
  type Experience,
  type LatexExport,
  type Project,
  type Resume,
} from "@/lib/types";

type Tab =
  | "content"
  | "tailor"
  | "scores"
  | "cover"
  | "import"
  | "design"
  | "ai"
  | "overleaf"
  | "settings";
type Busy =
  | "tailor"
  | "score"
  | "fetch"
  | "pdf"
  | "export"
  | "import"
  | "cover"
  | "latex"
  | "ai"
  | "command"
  | null;

const TAB_ROWS: TabItem<Tab>[][] = [
  [
    { id: "content", label: "Content", icon: PenLine },
    { id: "tailor", label: "Tailor", icon: Wand2 },
    { id: "scores", label: "Scores", icon: Gauge },
    { id: "cover", label: "Cover", icon: Mail },
    { id: "import", label: "Import", icon: Upload },
    { id: "design", label: "Design", icon: LayoutTemplate },
  ],
  [
    { id: "ai", label: "AI Builder", icon: MessagesSquare },
    { id: "overleaf", label: "Overleaf", icon: FileCode2 },
    { id: "settings", label: "Settings", icon: Settings2 },
  ],
];
const TABS = TAB_ROWS.flat();

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Save a blob as a file. The link must be in the page for every browser. */
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Keep the URL alive for a moment so the download can start.
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function BuilderPage() {
  const [resume, setResume] = useState<Resume>(sampleResume);
  const [jd, setJd] = useState("");
  const [jdUrl, setJdUrl] = useState("");
  const [template, setTemplate] = useState<string>(DEFAULT_TEMPLATE_ID);
  const [design, setDesign] = useState<DesignSettings>(DEFAULT_DESIGN);

  // Undo / redo history for resume, design and template.
  type Snapshot = { resume: Resume; design: DesignSettings; template: string };
  const [history, setHistory] = useState<Snapshot[]>(() => [
    { resume: sampleResume(), design: DEFAULT_DESIGN, template: DEFAULT_TEMPLATE_ID },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const skipHistoryRef = useRef(false);
  const [aiMessages, setAiMessages] = useState<AIBuilderMessage[]>([]);
  const [command, setCommand] = useState("");
  const [commandResult, setCommandResult] = useState<AICommandResult | null>(null);
  const [appliedActions, setAppliedActions] = useState<number[]>([]);
  const [tab, setTab] = useState<Tab>("content");
  const [showPreviewMobile, setShowPreviewMobile] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  const [result, setResult] = useState<AgentResult | null>(null);
  const [decided, setDecided] = useState<Record<string, "accepted" | "rejected">>({});
  const [cover, setCover] = useState<CoverLetterResult | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState("");
  const [xray, setXray] = useState<{ text: string; pages: number } | null>(null);
  const [latex, setLatex] = useState<LatexExport | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [exportNote, setExportNote] = useState("");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [bulletAiSuggestions, setBulletAiSuggestions] = useState<Record<string, BulletSuggestion>>({});
  const [improvingBullet, setImprovingBullet] = useState<string | null>(null);
  const [projectBulletAiSuggestions, setProjectBulletAiSuggestions] = useState<Record<string, BulletSuggestion>>({});
  const [improvingProjectBullet, setImprovingProjectBullet] = useState<string | null>(null);

  const [groqKey, setGroqKey] = useState("");
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [importText, setImportText] = useState("");
  const [importNote, setImportNote] = useState("");
  const [importWarnings, setImportWarnings] = useState<string[]>([]);

  // Hydrate from the browser, then keep everything local.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const start = params.get("tab");
    if (start && TABS.some((t) => t.id === start)) setTab(start as Tab);
    try {
      const savedResume = localStorage.getItem("smartcv-resume");
      if (savedResume) setResume(normalizeResume(JSON.parse(savedResume) as Partial<Resume>));
      setJd(localStorage.getItem("smartcv-jd") ?? "");
      setGroqKey(localStorage.getItem("smartcv-groq") ?? "");
      const savedModel = localStorage.getItem("smartcv-model");
      if (savedModel && GROQ_MODELS.includes(savedModel)) setModel(savedModel);
      const savedTemplate = localStorage.getItem("smartcv-template");
      if (savedTemplate) setTemplate(resolveTemplateId(savedTemplate));
      const savedDesign = localStorage.getItem("smartcv-design");
      if (savedDesign) setDesign(normalizeDesign(JSON.parse(savedDesign) as Partial<DesignSettings>));
      const savedChat = localStorage.getItem("smartcv-ai-chat");
      if (savedChat) {
        const parsedChat = JSON.parse(savedChat) as AIBuilderMessage[];
        if (Array.isArray(parsedChat)) {
          setAiMessages(
            parsedChat
              .filter(
                (m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
              )
              .map((m) => {
                const actions = Array.isArray(m.actions)
                  ? m.actions.filter((a) => a && typeof a === "object" && typeof a.kind === "string")
                  : [];
                return {
                  role: m.role,
                  content: m.content,
                  ...(actions.length ? { actions } : {}),
                  ...(m.decided === "accepted" || m.decided === "rejected"
                    ? { decided: m.decided }
                    : {}),
                };
              }),
          );
        }
      }
      const savedCover = localStorage.getItem("smartcv-cover");
      if (savedCover) setCover(JSON.parse(savedCover) as CoverLetterResult);
    } catch {
      /* start fresh */
    }
    api.health().then(setApiOnline);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("smartcv-resume", JSON.stringify(resume));
      setSavedAt(Date.now());
    } catch {
      /* storage full or blocked */
    }
  }, [resume]);

  useEffect(() => {
    try {
      localStorage.setItem("smartcv-jd", jd);
    } catch {
      /* ignore */
    }
  }, [jd]);

  useEffect(() => {
    try {
      localStorage.setItem("smartcv-groq", groqKey);
    } catch {
      /* ignore */
    }
  }, [groqKey]);

  useEffect(() => {
    try {
      localStorage.setItem("smartcv-model", model);
    } catch {
      /* ignore */
    }
  }, [model]);

  useEffect(() => {
    try {
      localStorage.setItem("smartcv-template", template);
    } catch {
      /* ignore */
    }
  }, [template]);

  useEffect(() => {
    try {
      localStorage.setItem("smartcv-design", JSON.stringify(design));
    } catch {
      /* ignore */
    }
  }, [design]);

  useEffect(() => {
    try {
      localStorage.setItem("smartcv-ai-chat", JSON.stringify(aiMessages));
    } catch {
      /* ignore */
    }
  }, [aiMessages]);

  useEffect(() => {
    try {
      if (cover) localStorage.setItem("smartcv-cover", JSON.stringify(cover));
      else localStorage.removeItem("smartcv-cover");
    } catch {
      /* ignore */
    }
  }, [cover]);

  // Record undo/redo snapshots whenever resume, design or template changes.
  useEffect(() => {
    if (skipHistoryRef.current) {
      skipHistoryRef.current = false;
      return;
    }
    setHistory((prev) => {
      const last = prev[historyIndex];
      if (
        last &&
        JSON.stringify(last.resume) === JSON.stringify(resume) &&
        JSON.stringify(last.design) === JSON.stringify(design) &&
        last.template === template
      ) {
        return prev;
      }
      const base = prev.slice(0, historyIndex + 1);
      const next = [...base, { resume, design, template }];
      const capped = next.length > 50 ? next.slice(next.length - 50) : next;
      const newIdx = capped.length - 1;
      setHistoryIndex(newIdx);
      return capped;
    });
  }, [resume, design, template]);

  // Check whether the rendered resume exceeds one A4 page (297mm ~ 1123px).
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const check = () => {
      const pxPerMm = 96 / 25.4;
      const pageHeight = 297 * pxPerMm;
      setOverflows(el.scrollHeight > pageHeight + 4);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [resume, design, template]);

  const patch = (p: Partial<Resume>) => setResume((r) => ({ ...r, ...p }));

  function moveSection(id: SectionId, direction: -1 | 1) {
    setDesign((d) => {
      const order = [...d.sectionOrder];
      const index = order.indexOf(id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= order.length) return d;
      [order[index], order[target]] = [order[target], order[index]];
      return { ...d, sectionOrder: order };
    });
  }

  function toggleSection(id: SectionId) {
    setDesign((d) => ({
      ...d,
      hiddenSections: d.hiddenSections.includes(id)
        ? d.hiddenSections.filter((s) => s !== id)
        : [...d.hiddenSections, id],
    }));
  }

  // Apply every proposed action from one chat message (after the user says yes).
  function applyChatActions(index: number) {
    const message = aiMessages[index];
    if (!message?.actions?.length || message.decided) return;
    message.actions.forEach((action) => applyActionToState(action));
    setAiMessages((prev) =>
      prev.map((m, i) => (i === index ? { ...m, decided: "accepted" } : m)),
    );
    setError("");
  }

  function rejectChatActions(index: number) {
    setAiMessages((prev) =>
      prev.map((m, i) => (i === index ? { ...m, decided: "rejected" } : m)),
    );
  }

  async function sendAi(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!jd.trim()) {
      setError("Paste a job description first — the AI Builder starts from a target job.");
      return;
    }

    // Yes/No answers to the last assistant proposal apply or skip it.
    const lastIndex = aiMessages.length - 1;
    const last = aiMessages[lastIndex];
    if (last && last.role === "assistant" && last.actions?.length && !last.decided) {
      const yes = /^(y|yes|yeah|yep|ok|okay|sure|apply|do it|confirm|go ahead)\b/i.test(trimmed);
      const no = /^(n|no|nope|skip|cancel|don'?t|reject|stop)\b/i.test(trimmed);
      if (yes || no) {
        const decided: "accepted" | "rejected" = yes ? "accepted" : "rejected";
        const settled = aiMessages.map((m, i) => (i === lastIndex ? { ...m, decided } : m));
        if (yes) {
          last.actions.forEach((action) => applyActionToState(action));
        }
        setAiMessages([
          ...settled,
          { role: "user", content: trimmed },
          {
            role: "assistant",
            content: yes
              ? `Applied ${last.actions.length} edit(s) to your resume. Check the preview.`
              : "Okay, I did not apply those edits.",
          },
        ]);
        setError("");
        return;
      }
    }

    // A new request supersedes any proposal the user did not answer.
    const base = aiMessages.map((m) =>
      m.role === "assistant" && m.actions?.length && !m.decided
        ? { ...m, decided: "rejected" as const }
        : m,
    );
    const next: AIBuilderMessage[] = [...base, { role: "user", content: trimmed }];
    setAiMessages(next);
    setBusy("ai");
    setError("");
    try {
      const res = await api.aiBuilder(resume, jd, next, design, model, groqKey || undefined);
      const actions = res.actions ?? [];
      const assistant: AIBuilderMessage = {
        role: "assistant",
        content: res.reply,
        ...(actions.length ? { actions } : {}),
      };
      setAiMessages([...next, assistant]);
    } catch (e) {
      setAiMessages(aiMessages);
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function runCommand() {
    const text = command.trim();
    if (!text) return;
    setBusy("command");
    setError("");
    try {
      const res = await api.aiCommand(resume, text, jd, design, model, groqKey || undefined);
      setCommandResult(res);
      setAppliedActions([]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  // A command only proposes edits. Each one lands here, and only when you apply it.
  function applyAction(action: AICommandAction, index: number) {
    applyActionToState(action);
    setAppliedActions((a) => (a.includes(index) ? a : [...a, index]));
  }

  function applyActionToState(action: AICommandAction) {
    switch (action.kind) {
      case "summary":
        patch({ summary: action.text });
        break;
      case "title":
        patch({ title: action.text });
        break;
      case "contact":
        if (["linkedin", "github", "website", "email", "phone", "location"].includes(action.field)) {
          patch({ [action.field]: action.text } as Partial<Resume>);
        }
        break;
      case "skills":
        setResume((r) => {
          const have = new Set(r.skills.map((s) => s.toLowerCase().trim()));
          const add = action.items.filter((s) => !have.has(s.toLowerCase().trim()));
          return { ...r, skills: [...r.skills, ...add] };
        });
        break;
      case "bullet":
        if (action.project_index >= 0) {
          setResume((r) => ({
            ...r,
            projects: r.projects.map((p, pi) => {
              if (pi !== action.project_index) return p;
              const bullets =
                action.bullet_index >= 0
                  ? p.bullets.map((b, bi) => (bi === action.bullet_index ? action.text : b))
                  : [...p.bullets, action.text];
              return { ...p, bullets };
            }),
          }));
        } else {
          setResume((r) => ({
            ...r,
            experience: r.experience.map((e, ei) => {
              if (ei !== action.exp_index) return e;
              const bullets =
                action.bullet_index >= 0
                  ? e.bullets.map((b, bi) => (bi === action.bullet_index ? action.text : b))
                  : [...e.bullets, action.text];
              return { ...e, bullets };
            }),
          }));
        }
        break;
      case "section_order":
        setDesign((d) => ({
          ...d,
          sectionOrder: normalizeDesign({ ...d, sectionOrder: action.order as SectionId[] })
            .sectionOrder,
        }));
        break;
      case "hidden_sections":
        setDesign((d) => ({ ...d, hiddenSections: action.hidden as SectionId[] }));
        break;
      case "density":
        setDesign((d) => ({ ...d, density: action.value as Density }));
        break;
      case "font":
        setDesign((d) => ({ ...d, font: action.value as DesignSettings["font"] }));
        break;
      case "heading":
        setDesign((d) => ({ ...d, heading: action.value as DesignSettings["heading"] }));
        break;
      case "accent":
        setDesign((d) => ({ ...d, accent: action.value }));
        break;
    }
  }

  function applyAllActions() {
    if (!commandResult) return;
    commandResult.actions.forEach((action, index) => {
      if (!appliedActions.includes(index)) applyAction(action, index);
    });
  }

  const patchExperience = (id: string, p: Partial<Experience>) =>
    setResume((r) => ({
      ...r,
      experience: r.experience.map((e) => (e.id === id ? { ...e, ...p } : e)),
    }));

  const patchEducation = (id: string, p: Partial<Education>) =>
    setResume((r) => ({
      ...r,
      education: r.education.map((e) => (e.id === id ? { ...e, ...p } : e)),
    }));

  const addExperience = () =>
    setResume((r) => ({
      ...r,
      experience: [
        ...r.experience,
        {
          id: uid(),
          role: "",
          company: "",
          location: "",
          start: "",
          end: "",
          bullets: [""],
          hidden_bullets: [],
        },
      ],
    }));

  const removeExperience = (id: string) =>
    setResume((r) => ({ ...r, experience: r.experience.filter((e) => e.id !== id) }));

  const addBullet = (expId: string) =>
    setResume((r) => ({
      ...r,
      experience: r.experience.map((e) =>
        e.id === expId ? { ...e, bullets: [...e.bullets, ""] } : e,
      ),
    }));

  const removeBullet = (expId: string, index: number) =>
    setResume((r) => ({
      ...r,
      experience: r.experience.map((e) => (e.id === expId ? removeBulletAt(e, index) : e)),
    }));

  const toggleBullet = (expId: string, index: number) =>
    setResume((r) => ({
      ...r,
      experience: r.experience.map((e) => (e.id === expId ? toggleBulletAt(e, index) : e)),
    }));

  const addEducation = () =>
    setResume((r) => ({
      ...r,
      education: [
        ...r.education,
        { id: uid(), school: "", degree: "", field: "", start: "", end: "", notes: "" },
      ],
    }));

  const removeEducation = (id: string) =>
    setResume((r) => ({ ...r, education: r.education.filter((e) => e.id !== id) }));

  const addProject = () =>
    setResume((r) => ({
      ...r,
      projects: [
        ...r.projects,
        { id: uid(), name: "", link: "", description: "", bullets: [""], hidden_bullets: [] },
      ],
    }));

  const removeProject = (id: string) =>
    setResume((r) => ({ ...r, projects: r.projects.filter((p) => p.id !== id) }));

  const patchProject = (id: string, p: Partial<Project>) =>
    setResume((r) => ({
      ...r,
      projects: r.projects.map((proj) => (proj.id === id ? { ...proj, ...p } : proj)),
    }));

  const addProjectBullet = (projectId: string) =>
    setResume((r) => ({
      ...r,
      projects: r.projects.map((proj) =>
        proj.id === projectId ? { ...proj, bullets: [...proj.bullets, ""] } : proj,
      ),
    }));

  const removeProjectBullet = (projectId: string, index: number) =>
    setResume((r) => ({
      ...r,
      projects: r.projects.map((proj) => (proj.id === projectId ? removeBulletAtProject(proj, index) : proj)),
    }));

  const toggleProjectBullet = (projectId: string, index: number) =>
    setResume((r) => ({
      ...r,
      projects: r.projects.map((proj) => (proj.id === projectId ? toggleBulletAtProject(proj, index) : proj)),
    }));

  const addCertification = () =>
    setResume((r) => ({
      ...r,
      certifications: [
        ...r.certifications,
        { id: uid(), name: "", issuer: "", date: "", link: "", notes: "" },
      ],
    }));

  const removeCertification = (id: string) =>
    setResume((r) => ({ ...r, certifications: r.certifications.filter((c) => c.id !== id) }));

  const patchCertification = (id: string, p: Partial<Certification>) =>
    setResume((r) => ({
      ...r,
      certifications: r.certifications.map((c) => (c.id === id ? { ...c, ...p } : c)),
    }));

  const addCustomSection = () =>
    setResume((r) => ({
      ...r,
      customSections: [...r.customSections, { id: uid(), title: "", items: [""], hidden: false }],
    }));

  const removeCustomSection = (id: string) =>
    setResume((r) => ({ ...r, customSections: r.customSections.filter((s) => s.id !== id) }));

  const patchCustomSection = (id: string, p: Partial<CustomSection>) =>
    setResume((r) => ({
      ...r,
      customSections: r.customSections.map((s) => (s.id === id ? { ...s, ...p } : s)),
    }));

  const sugKey = (expIndex: number, bulletIndex: number) => `${expIndex}:${bulletIndex}`;

  const suggestionFor = (expIndex: number, bulletIndex: number) =>
    result?.suggestions.find(
      (s) =>
        s.exp_index === expIndex &&
        s.bullet_index === bulletIndex &&
        !decided[sugKey(expIndex, bulletIndex)],
    );

  const pendingCount = useMemo(
    () =>
      (result?.suggestions ?? []).filter(
        (s) => !decided[sugKey(s.exp_index, s.bullet_index)],
      ).length,
    [result, decided],
  );

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  function undo() {
    if (historyIndex <= 0) return;
    const newIndex = historyIndex - 1;
    const snap = history[newIndex];
    skipHistoryRef.current = true;
    setResume(snap.resume);
    setDesign(snap.design);
    setTemplate(snap.template);
    setHistoryIndex(newIndex);
  }

  function redo() {
    if (historyIndex >= history.length - 1) return;
    const newIndex = historyIndex + 1;
    const snap = history[newIndex];
    skipHistoryRef.current = true;
    setResume(snap.resume);
    setDesign(snap.design);
    setTemplate(snap.template);
    setHistoryIndex(newIndex);
  }

  // Keyboard shortcuts for undo/redo.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [historyIndex, history]);

  const runScore = useCallback(
    async (quiet = false) => {
      if (!quiet) setBusy("score");
      setError("");
      try {
        const scored = await api.score(resume, jd.trim() || undefined);
        setResult((prev) =>
          prev
            ? {
                ...prev,
                format_score: scored.format_score,
                format_breakdown: scored.format_breakdown,
                match_score: scored.match_score,
                match_breakdown: scored.match_breakdown,
                matched_keywords: scored.matched_keywords,
                missing_keywords: scored.missing_keywords,
                jd_title: scored.jd_title,
                jd_skills: scored.jd_skills,
                jd_required_skills: scored.jd_required_skills,
                jd_preferred_skills: scored.jd_preferred_skills,
                jd_seniority: scored.jd_seniority,
                jd_years: scored.jd_years,
              }
            : scored,
        );
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        if (!quiet) setBusy(null);
      }
    },
    [resume, jd],
  );

  // Format Score should appear as soon as the Scores tab opens, and refresh
  // quietly after edits. Job Match only exists when a JD is present.
  useEffect(() => {
    if (tab !== "scores" || apiOnline === false) return;
    const timer = window.setTimeout(() => {
      void runScore(true);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [tab, runScore, apiOnline]);

  const generateLatex = useCallback(
    async (quiet = false) => {
      if (!quiet) setBusy("latex");
      try {
        const res = await api.exportLatex(resume, design);
        setLatex(res);
        if (!quiet) setError("");
      } catch (e) {
        if (!quiet) setError(errorMessage(e));
      } finally {
        if (!quiet) setBusy(null);
      }
    },
    [resume, design],
  );

  // The Overleaf source regenerates quietly whenever the resume changes.
  useEffect(() => {
    if (tab !== "overleaf" || apiOnline === false) return;
    const timer = window.setTimeout(() => {
      void generateLatex(true);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [tab, generateLatex, apiOnline]);

  function downloadLatex() {
    if (!latex?.tex) return;
    const blob = new Blob([latex.tex], { type: "text/x-tex;charset=utf-8" });
    saveBlob(blob, latex.filename || "smartcv-resume.tex");
  }

  async function downloadPdf() {
    setExportNote("");
    setError("");
    if (apiOnline === false) {
      setError(
        'PDF download needs the API server. The print window is opening instead — pick "Save as PDF" as the destination.',
      );
      window.print();
      return;
    }
    setBusy("export");
    try {
      const style = resolveCanvasStyle(template, design);
      const { blob, filename } = await api.exportPdf({
        resume,
        layout: style.spec.layout,
        accent: style.accent,
        soft: style.soft,
        heading: style.heading,
        font: style.font,
        density: style.design.density,
        section_order: style.design.sectionOrder,
        hidden_sections: style.design.hiddenSections,
      });
      saveBlob(blob, filename);
      setExportNote(`Saved ${filename} as an A4 PDF. Check your Downloads folder.`);
    } catch (e) {
      setError(
        `The PDF file could not be built (${errorMessage(e)}). The print window is opening instead — pick "Save as PDF" as the destination.`,
      );
      window.print();
    } finally {
      setBusy(null);
    }
  }

  async function runTailor() {
    if (!jd.trim()) {
      setError("Paste a job description first — tailoring needs a target job.");
      setTab("tailor");
      return;
    }
    setBusy("tailor");
    setError("");
    try {
      const res = await api.tailor(resume, jd, model, groqKey || undefined);
      setResult(res);
      setDecided({});
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function fetchUrl() {
    if (!jdUrl.trim()) return;
    setBusy("fetch");
    setError("");
    try {
      const res = await api.fetchJd(jdUrl);
      setJd(res.text);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function runImport(text: string) {
    if (text.trim().length < 40) {
      setError("Paste your full resume text first (at least a few lines).");
      return;
    }
    setBusy("import");
    setError("");
    setImportNote("");
    setImportWarnings([]);
    try {
      const result = await api.importText(text, model, groqKey || undefined);
      const filled = normalizeResume(result.resume);
      if (filled.experience.length === 0) {
        filled.experience = [
          {
            id: uid(),
            role: "",
            company: "",
            location: "",
            start: "",
            end: "",
            bullets: [""],
            hidden_bullets: [],
          },
        ];
      }
      setResume(filled);
      setDecided({});
      setResult(null);
      setLatex(null);
      setImportWarnings(result.warnings);
      setImportNote("Imported — check every field in Content, then tailor it to a job.");
      setTab("content");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function importPdfFile(file: File) {
    setBusy("import");
    setError("");
    setImportNote("");
    setImportWarnings([]);
    try {
      const parsed = await api.parsePdf(file);
      setImportText(parsed.text);
      await runImport(parsed.text);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  function updateImportText(value: string) {
    setImportText(value);
    if (importNote) setImportNote("");
    if (importWarnings.length) setImportWarnings([]);
  }

  function clearImportText() {
    setImportText("");
    setImportNote("");
    setImportWarnings([]);
  }

  async function uploadPdf(file: File) {
    setBusy("pdf");
    setError("");
    try {
      setXray(await api.parsePdf(file));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function generateCover() {
    if (!jd.trim()) {
      setError("Paste a job description first — the letter needs a target job.");
      setTab("tailor");
      return;
    }
    setBusy("cover");
    setError("");
    try {
      setCover(await api.coverLetter(resume, jd, model, groqKey || undefined));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  function updateCoverText(text: string) {
    setCover((prev) => (prev ? { ...prev, text } : prev));
  }

  function downloadCover() {
    if (!cover?.text) return;
    const blob = new Blob([cover.text], { type: "text/plain;charset=utf-8" });
    saveBlob(blob, "cover-letter.txt");
  }

  function acceptSuggestion(s: BulletSuggestion) {
    setResume((r) => ({
      ...r,
      experience: r.experience.map((e, ei) =>
        ei === s.exp_index
          ? {
              ...e,
              bullets: e.bullets.map((b, bi) => (bi === s.bullet_index ? s.suggested : b)),
            }
          : e,
      ),
    }));
    setDecided((d) => ({ ...d, [sugKey(s.exp_index, s.bullet_index)]: "accepted" }));
  }

  function rejectSuggestion(expIndex: number, bulletIndex: number) {
    setDecided((d) => ({ ...d, [sugKey(expIndex, bulletIndex)]: "rejected" }));
  }

  async function improveBullet(expIndex: number, bulletIndex: number) {
    const key = `${expIndex}:${bulletIndex}`;
    setImprovingBullet(key);
    setError("");
    try {
      const res = await api.aiCommand(
        resume,
        `Tighten bullet ${bulletIndex + 1} in role ${expIndex + 1}`,
        jd,
        design,
        model,
        groqKey || undefined,
      );
      const action = res.actions.find(
        (a) => a.kind === "bullet" && a.exp_index === expIndex && a.bullet_index === bulletIndex,
      );
      if (!action) {
        setError(res.reply || "No improvement found for that bullet.");
        return;
      }
      const original = resume.experience[expIndex]?.bullets?.[bulletIndex] ?? "";
      const suggestion: BulletSuggestion = {
        exp_index: expIndex,
        bullet_index: bulletIndex,
        original,
        suggested: action.text,
        reason: "AI command suggestion — review before applying.",
        keywords: [],
        safety: action.flagged ? "flagged" : "ok",
        safety_notes: action.notes ?? [],
      };
      setBulletAiSuggestions((prev) => ({ ...prev, [key]: suggestion }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setImprovingBullet(null);
    }
  }

  async function improveProjectBullet(projectIndex: number, bulletIndex: number) {
    const key = `${projectIndex}:${bulletIndex}`;
    setImprovingProjectBullet(key);
    setError("");
    try {
      const res = await api.aiCommand(
        resume,
        `Tighten bullet ${bulletIndex + 1} in project ${projectIndex + 1}`,
        jd,
        design,
        model,
        groqKey || undefined,
      );
      const action = res.actions.find(
        (a) => a.kind === "bullet" && a.project_index === projectIndex && a.bullet_index === bulletIndex,
      );
      if (!action) {
        setError(res.reply || "No improvement found for that bullet.");
        return;
      }
      const original = resume.projects[projectIndex]?.bullets?.[bulletIndex] ?? "";
      const suggestion: BulletSuggestion = {
        exp_index: -1,
        bullet_index: bulletIndex,
        original,
        suggested: action.text,
        reason: "AI command suggestion — review before applying.",
        keywords: [],
        safety: action.flagged ? "flagged" : "ok",
        safety_notes: action.notes ?? [],
      };
      // Store under a project-specific key namespace to avoid clashing with experience keys.
      setProjectBulletAiSuggestions((prev) => ({ ...prev, [key]: suggestion }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setImprovingProjectBullet(null);
    }
  }

  function acceptProjectBulletAi(projectIndex: number, bulletIndex: number) {
    const key = `${projectIndex}:${bulletIndex}`;
    const s = projectBulletAiSuggestions[key];
    if (!s) return;
    setResume((r) => ({
      ...r,
      projects: r.projects.map((p, pi) =>
        pi === projectIndex
          ? { ...p, bullets: p.bullets.map((b, bi) => (bi === bulletIndex ? s.suggested : b)) }
          : p,
      ),
    }));
    setProjectBulletAiSuggestions((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function rejectProjectBulletAi(projectIndex: number, bulletIndex: number) {
    const key = `${projectIndex}:${bulletIndex}`;
    setProjectBulletAiSuggestions((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function acceptBulletAi(expIndex: number, bulletIndex: number) {
    const key = `${expIndex}:${bulletIndex}`;
    const s = bulletAiSuggestions[key];
    if (!s) return;
    setResume((r) => ({
      ...r,
      experience: r.experience.map((e, ei) =>
        ei === expIndex
          ? { ...e, bullets: e.bullets.map((b, bi) => (bi === bulletIndex ? s.suggested : b)) }
          : e,
      ),
    }));
    setBulletAiSuggestions((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function rejectBulletAi(expIndex: number, bulletIndex: number) {
    const key = `${expIndex}:${bulletIndex}`;
    setBulletAiSuggestions((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function acceptSummary() {
    if (!result?.summary_suggestion) return;
    patch({ summary: result.summary_suggestion });
    setDecided((d) => ({ ...d, summary: "accepted" }));
  }

  function rejectSummary() {
    setDecided((d) => ({ ...d, summary: "rejected" }));
  }

  function resetSample() {
    setResume(sampleResume());
    setDecided({});
    setResult(null);
    setCover(null);
    setLatex(null);
    setImportNote("");
    setImportWarnings([]);
  }

  function exportMyData() {
    const payload = { resume, design, template, jd, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    saveBlob(blob, "smartcv-data.json");
  }

  function clearAll() {
    setResume(emptyResume());
    setDecided({});
    setResult(null);
    setCover(null);
    setLatex(null);
    setAiMessages([]);
    setCommandResult(null);
    setAppliedActions([]);
    setImportNote("");
    setImportWarnings([]);
  }

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <header className="sticky top-0 z-20 flex shrink-0 items-center gap-3 border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur">
        <Link
          href="/"
          className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft hover:text-ink"
        >
          <ArrowLeft size={15} />
          <span className="font-serif text-[16px] font-semibold tracking-tight text-ink">SmartCV</span>
        </Link>
        <span className="hidden text-line sm:inline">|</span>
        <button
          type="button"
          onClick={() => setTab("design")}
          className="hidden items-center gap-1.5 rounded-md border border-line bg-white px-2.5 py-1 text-[12px] font-semibold text-ink-soft hover:bg-paper-2 md:inline-flex"
          title="Change template and layout in Design"
        >
          <LayoutTemplate size={13} /> {getTemplate(template).name}
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            className="btn btn-ghost px-2 py-1.5 text-[12px] disabled:opacity-40"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            className="btn btn-ghost px-2 py-1.5 text-[12px] disabled:opacity-40"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 size={14} />
          </button>
        </div>
        <div className="flex-1" />
        <span className="hidden items-center gap-1.5 text-[11.5px] text-ink-soft lg:flex">
          <span className={`h-2 w-2 rounded-full ${apiOnline ? "bg-accent" : "bg-warn"}`} />
          {apiOnline === null
            ? "Checking API…"
            : apiOnline
              ? "API connected"
              : "API offline — editing and print still work"}
        </span>
        <button
          type="button"
          onClick={() => setShowPreviewMobile((v) => !v)}
          className="btn btn-ghost px-2.5 py-1.5 text-[12.5px] md:hidden"
        >
          <Eye size={14} /> {showPreviewMobile ? "Edit" : "Preview"}
        </button>
        <button
          type="button"
          onClick={() => void downloadPdf()}
          disabled={busy === "export"}
          className="btn btn-primary px-4 py-2 text-[13px]"
          title="Download a real A4 PDF file"
        >
          {busy === "export" ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
          {busy === "export" ? "Building PDF…" : "Download PDF"}
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          className={`${showPreviewMobile ? "hidden" : "flex"} min-h-0 w-full shrink-0 flex-col border-r border-line bg-white md:flex md:w-[440px] lg:w-[480px]`}
        >
          <CommandBar
            command={command}
            onCommandChange={setCommand}
            busy={busy === "command"}
            result={commandResult}
            applied={appliedActions}
            hasKey={Boolean(groqKey)}
            onRun={() => void runCommand()}
            onApply={applyAction}
            onApplyAll={applyAllActions}
            onDismiss={() => {
              setCommandResult(null);
              setAppliedActions([]);
            }}
          />

          <TabNav
            rows={TAB_ROWS}
            active={tab}
            onChange={setTab}
            label="Builder sections"
            badges={{ tailor: pendingCount || undefined }}
          />

          {error && (
            <p
              role="alert"
              className="mx-3 mt-2 shrink-0 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[12px] leading-snug text-warn"
            >
              {error}
            </p>
          )}

          {apiOnline === false && (
            <p className="mx-3 mt-2 shrink-0 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[11.5px] leading-snug text-warn">
              Python API offline at localhost:8000. Start it with{" "}
              <code className="font-mono">uvicorn app.main:app --port 8000</code> in{" "}
              <code className="font-mono">services/api</code>. Editing and print export still work.
            </p>
          )}

          {exportNote && (
            <p
              role="status"
              className="mx-3 mt-2 shrink-0 rounded-lg border border-accent-line bg-accent-soft px-3 py-2 text-[12px] leading-snug text-accent"
            >
              {exportNote}
            </p>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            {tab === "content" && (
              <ContentPanel
                resume={resume}
                onPatch={patch}
                onPatchExperience={patchExperience}
                onPatchEducation={patchEducation}
                onAddExperience={addExperience}
                onRemoveExperience={removeExperience}
                onAddBullet={addBullet}
                onRemoveBullet={removeBullet}
                onToggleBullet={toggleBullet}
                onAddEducation={addEducation}
                onRemoveEducation={removeEducation}
                onAddProject={addProject}
                onRemoveProject={removeProject}
                onPatchProject={patchProject}
                onAddProjectBullet={addProjectBullet}
                onRemoveProjectBullet={removeProjectBullet}
                onToggleProjectBullet={toggleProjectBullet}
                onAddCertification={addCertification}
                onRemoveCertification={removeCertification}
                onPatchCertification={patchCertification}
                onAddCustomSection={addCustomSection}
                onRemoveCustomSection={removeCustomSection}
                onPatchCustomSection={patchCustomSection}
                suggestionFor={suggestionFor}
                onAcceptSuggestion={acceptSuggestion}
                onRejectSuggestion={rejectSuggestion}
                summarySuggestion={result?.summary_suggestion ?? null}
                summaryDecided={Boolean(decided.summary)}
                onAcceptSummary={acceptSummary}
                onRejectSummary={rejectSummary}
                hiddenSections={design.hiddenSections}
                onToggleSection={(id) => toggleSection(id as any)}
                savedAt={savedAt}
                onImproveBullet={improveBullet}
                improvingBullet={improvingBullet}
                bulletAiSuggestionFor={(ei, bi) => bulletAiSuggestions[`${ei}:${bi}`]}
                onAcceptBulletAi={acceptBulletAi}
                onRejectBulletAi={rejectBulletAi}
                onImproveProjectBullet={improveProjectBullet}
                improvingProjectBullet={improvingProjectBullet}
                projectBulletAiSuggestionFor={(pi, bi) => projectBulletAiSuggestions[`${pi}:${bi}`]}
                onAcceptProjectBulletAi={acceptProjectBulletAi}
                onRejectProjectBulletAi={rejectProjectBulletAi}
              />
            )}

            {tab === "tailor" && (
              <TailorPanel
                jd={jd}
                onJdChange={setJd}
                jdUrl={jdUrl}
                onJdUrlChange={setJdUrl}
                onFetchUrl={fetchUrl}
                onLoadSample={() => setJd(SAMPLE_JD)}
                onTailor={runTailor}
                busy={busy === "tailor" || busy === "fetch" ? busy : null}
                result={result}
                pendingCount={pendingCount}
                onReview={() => setTab("content")}
                hasKey={Boolean(groqKey)}
              />
            )}

            {tab === "scores" && (
              <ScoresPanel
                format={result?.format_score ?? 0}
                formatBreakdown={result?.format_breakdown ?? []}
                match={result?.match_score ?? null}
                matchBreakdown={result?.match_breakdown ?? []}
                hasJd={Boolean(jd.trim())}
                busy={busy === "score"}
                jd={jd}
                onJdChange={setJd}
                onLoadSampleJd={() => setJd(SAMPLE_JD)}
                onRunAts={() => void runScore()}
                jdTitle={result?.jd_title ?? ""}
                jdSeniority={result?.jd_seniority ?? ""}
                jdYears={result?.jd_years ?? null}
                jdRequired={result?.jd_required_skills ?? []}
                jdPreferred={result?.jd_preferred_skills ?? []}
                matched={result?.matched_keywords ?? []}
                missing={result?.missing_keywords ?? []}
                xray={xray}
                onUploadPdf={uploadPdf}
                parsingPdf={busy === "pdf"}
              />
            )}

            {tab === "cover" && (
              <CoverLetterPanel
                hasJd={Boolean(jd.trim())}
                busy={busy === "cover"}
                result={cover}
                onGenerate={generateCover}
                onTextChange={updateCoverText}
                onDownload={downloadCover}
              />
            )}

            {tab === "import" && (
              <ImportPanel
                busy={busy === "import"}
                text={importText}
                onTextChange={updateImportText}
                onImport={() => void runImport(importText)}
                onPdf={importPdfFile}
                onClearText={clearImportText}
                note={importNote}
                warnings={importWarnings}
                onReview={() => setTab("content")}
                apiOnline={apiOnline}
              />
            )}

            {tab === "design" && (
              <DesignPanel
                template={template}
                onTemplateChange={(id) => setTemplate(resolveTemplateId(id))}
                design={design}
                onDesignChange={(patchDesign) => setDesign((d) => ({ ...d, ...patchDesign }))}
                onMoveSection={moveSection}
                onToggleSection={toggleSection}
                onResetDesign={() => setDesign(DEFAULT_DESIGN)}
              />
            )}

            {tab === "ai" && (
              <AIBuilderPanel
                messages={aiMessages}
                busy={busy === "ai"}
                hasJd={Boolean(jd.trim())}
                hasKey={Boolean(groqKey)}
                onSend={(text) => void sendAi(text)}
                onClear={() => setAiMessages([])}
                onGoToJd={() => setTab("tailor")}
                onApplyActions={applyChatActions}
                onRejectActions={rejectChatActions}
              />
            )}

            {tab === "overleaf" && (
              <OverleafPanel
                tex={latex?.tex ?? ""}
                filename={latex?.filename ?? "smartcv-resume.tex"}
                busy={busy === "latex"}
                warnings={latex?.warnings ?? []}
                apiOnline={apiOnline}
                onRefresh={() => void generateLatex(false)}
                onDownload={downloadLatex}
              />
            )}

            {tab === "settings" && (
              <SettingsPanel
                groqKey={groqKey}
                onGroqKeyChange={setGroqKey}
                model={model}
                onModelChange={setModel}
                onResetSample={resetSample}
                onClearAll={clearAll}
                onExportData={exportMyData}
              />
            )}
          </div>
        </aside>

        <main
          className={`${showPreviewMobile ? "flex" : "hidden"} desk min-w-0 flex-1 overflow-y-auto md:flex`}
        >
          <div className="mx-auto w-full max-w-[860px] px-4 py-8">
            {overflows && (
              <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[12px] text-warn">
                <span>Content exceeds one page. Trim it to fit one page.</span>
                <button
                  type="button"
                  onClick={() => setResume((r) => trimToOnePage(r))}
                  className="btn btn-ghost px-2.5 py-1 text-[12px]"
                >
                  Fit to one page
                </button>
              </div>
            )}
            <div id="resume-print" ref={canvasRef} className="paper-sheet mx-auto w-full max-w-[794px]">
              <ResumeCanvas resume={resume} template={template} design={design} />
            </div>
            <p className="mt-4 text-center text-[11.5px] text-ink-soft">
              Live preview = print output. Free export, no watermark.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
