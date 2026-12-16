import Link from "next/link";
import {
  ArrowRight,
  Check,
  Download,
  Eye,
  FileSearch,
  LayoutTemplate,
  Mail,
  MessagesSquare,
  Plus,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { ResumeCanvas } from "@/components/ResumeCanvas";
import { Reveal } from "@/components/Reveal";
import { DEFAULT_TEMPLATE_ID } from "@/lib/templates";
import { SAMPLE_RESUME } from "@/lib/types";

const GITHUB = "https://github.com/Nitishvox/SmartCV";

const STEPS = [
  {
    icon: Upload,
    title: "Start with your words",
    body: "Import a PDF or paste your text. Your master resume stays in your browser — no account, no twenty saved files.",
  },
  {
    icon: Wand2,
    title: "Paste the job",
    body: "Paste a job description or fetch a posting URL. The pipeline reads the requirements and finds the gaps.",
  },
  {
    icon: Eye,
    title: "Review every diff",
    body: "Each suggestion is a before-and-after. Accept or reject per bullet. The safety net flags new numbers and names.",
  },
  {
    icon: Download,
    title: "Export free",
    body: "The preview and the PDF use the same component. Clean A4 output, no watermark, no paywall at the last step.",
  },
];

const FEATURES = [
  {
    icon: FileSearch,
    title: "Real Parser X-Ray",
    body: "Upload a PDF and read the exact text an ATS extracts. If a heading vanishes, you see it before an employer does.",
  },
  {
    icon: ShieldCheck,
    title: "No invented claims",
    body: "A deterministic safety net compares every suggestion to your original. New numbers, tools, titles and names get flagged.",
  },
  {
    icon: Eye,
    title: "Master resume, toggleable bullets",
    body: "Keep one master resume. Hide a bullet for one application and keep it for the next — no duplicate files.",
  },
  {
    icon: LayoutTemplate,
    title: "150 editable templates",
    body: "Five layouts, ten colour palettes and three heading styles. Move any section up or down, hide it, change the font, heading style, accent colour or spacing.",
  },
  {
    icon: MessagesSquare,
    title: "AI Builder that asks questions",
    body: "Chat with an agent that reads your resume and the job description. It asks about the work you did, the results and your links, then drafts descriptions from your answers.",
  },
  {
    icon: Mail,
    title: "Grounded cover letter",
    body: "A short letter built from your resume and the posting. It may reuse your facts and matched skills, not invent stories.",
  },
  {
    icon: Sparkles,
    title: "Bring your own key",
    body: "Use a free Groq key for full rewrites, or the built-in local engine. Keys are sent per request and never stored.",
  },
];

type ThumbKind = "single" | "sidebar" | "banner" | "latex";

const TEMPLATE_CARDS: {
  kind: ThumbKind;
  name: string;
  note: string;
  blurb: string;
  accent: string;
  soft: string;
}[] = [
  {
    kind: "single",
    name: "Single Column",
    note: "ATS-safe default",
    blurb: "One reading order, full-width sections, maximum content density. Five colour palettes and three heading styles.",
    accent: "#0d5c4a",
    soft: "#e7f0ec",
  },
  {
    kind: "sidebar",
    name: "Sidebar",
    note: "Two-column layout",
    blurb: "Experience in the main column, skills and education in a quiet side panel. Move sections between the columns by reordering.",
    accent: "#1e3a8a",
    soft: "#e8edf9",
  },
  {
    kind: "banner",
    name: "Header Banner",
    note: "Colour band header",
    blurb: "A strong colour band at the top with your name, role and contact line. The accent colour is yours to change.",
    accent: "#92400e",
    soft: "#faf0e4",
  },
  {
    kind: "latex",
    name: "Overleaf / LaTeX",
    note: "Compile in Overleaf",
    blurb: "Centered classic LaTeX header. Download the matching .tex and compile it on Overleaf with pdfLaTeX.",
    accent: "#7f1d1d",
    soft: "#f8e8e8",
  },
];

const FEATURE_TONES = [
  "bg-accent-soft text-accent",
  "bg-paper-2 text-ink",
  "bg-warn-soft text-warn",
  "bg-accent-soft text-accent-strong",
  "bg-paper-2 text-accent",
  "bg-warn-soft text-warn",
  "bg-accent-soft text-accent",
];

function TemplateThumb({ kind, accent, soft }: { kind: ThumbKind; accent: string; soft: string }) {
  return (
    <div
      className="mb-4 aspect-[4/3] overflow-hidden rounded-lg border border-line p-3"
      style={{ background: soft }}
    >
      <div className="h-full rounded-sm bg-white p-3 shadow-sm">
        {kind === "banner" ? (
          <div className="-m-3 mb-2 h-8" style={{ background: accent }} />
        ) : (
          <>
            <div
              className={`h-2 w-1/2 rounded ${kind === "latex" ? "mx-auto" : ""}`}
              style={{ background: accent }}
            />
            <div className={`mt-1 h-1 w-1/3 rounded bg-line ${kind === "latex" ? "mx-auto" : ""}`} />
          </>
        )}
        {kind === "single" && (
          <div className="mt-3 space-y-1.5">
            {[90, 100, 80, 95, 70, 88].map((w, i) => (
              <div
                key={i}
                className="h-1 rounded bg-line"
                style={{ width: `${w}%`, background: i === 0 ? accent : undefined }}
              />
            ))}
          </div>
        )}
        {kind === "sidebar" && (
          <div className="mt-3 grid grid-cols-[1fr_2fr] gap-2">
            <div className="space-y-1.5 rounded-sm p-1" style={{ background: soft }}>
              {[70, 90, 60, 80].map((w, i) => (
                <div
                  key={i}
                  className="h-1 rounded bg-line"
                  style={{ width: `${w}%`, background: i === 0 ? accent : undefined }}
                />
              ))}
            </div>
            <div className="space-y-1.5">
              {[100, 85, 95, 70, 90].map((w, i) => (
                <div
                  key={i}
                  className="h-1 rounded bg-line"
                  style={{ width: `${w}%` }}
                />
              ))}
            </div>
          </div>
        )}
        {kind === "banner" && (
          <div className="space-y-1.5">
            {[100, 85, 95, 70, 90, 80].map((w, i) => (
              <div
                key={i}
                className="h-1 rounded bg-line"
                style={{ width: `${w}%`, background: i === 0 ? accent : undefined }}
              />
            ))}
          </div>
        )}
        {kind === "latex" && (
          <div className="mt-2 space-y-1.5">
            <div className="mx-auto h-1 w-1/4 rounded bg-line" />
            <div className="mx-auto h-1 w-1/3 rounded bg-line" />
            <div className="mt-2 h-1 w-full rounded" style={{ background: accent }} />
            {[100, 90, 96, 84].map((w, i) => (
              <div key={i} className="h-1 rounded bg-line" style={{ width: `${w}%` }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <main className="min-h-dvh bg-paper text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3.5">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-ink font-serif text-[13px] font-bold text-white">
              S
            </span>
            <span className="font-serif text-[19px] font-semibold tracking-tight">SmartCV</span>
          </Link>
          <nav className="ml-4 hidden items-center gap-6 text-[13px] font-medium text-ink-soft md:flex">
            <a href="#scores" className="hover:text-ink">
              Scores
            </a>
            <a href="#how" className="hover:text-ink">
              How it works
            </a>
            <a href="#features" className="hover:text-ink">
              Features
            </a>
            <a href="#pricing" className="hover:text-ink">
              Pricing
            </a>
          </nav>
          <div className="flex-1" />
          <a
            href={GITHUB}
            target="_blank"
            rel="noreferrer"
            className="hidden text-[13px] font-semibold text-ink-soft hover:text-ink sm:block"
          >
            GitHub
          </a>
          <Link href="/builder" className="btn btn-primary px-4 py-2 text-[13px]">
            Open the builder <ArrowRight size={14} />
          </Link>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-12 lg:grid-cols-[1.05fr_0.95fr] lg:pt-16">
        <Reveal>
          <p className="inline-flex">
            <span className="badge badge-accent">Open source · MIT · No account needed</span>
          </p>
          <h1 className="mt-4 font-serif text-[42px] font-semibold leading-[1.04] tracking-tight sm:text-[54px]">
            A resume that fits the job — without invented claims.
          </h1>
          <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-soft">
            Paste your resume and a job description. SmartCV lightly rewrites your own bullets against
            the posting, shows every change as a before-and-after you approve, and exports a clean,
            watermark-free PDF.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/builder" className="btn btn-primary px-5 py-3 text-[14px]">
              Start with the builder <ArrowRight size={16} />
            </Link>
            <Link href="/builder?tab=import" className="btn btn-ghost px-5 py-3 text-[14px]">
              <Upload size={15} /> Import a resume
            </Link>
          </div>
          <ul className="mt-9 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-ink-soft">
            {["Free PDF export", "Your data stays in your browser", "Works without an API key"].map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <Check size={14} className="text-accent" />
                {item}
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={120} className="relative pb-12">
          <div className="desk hero-float rounded-2xl p-4 sm:p-6">
            <div className="paper-sheet mx-auto max-h-[520px] overflow-hidden rounded-sm">
              <ResumeCanvas resume={SAMPLE_RESUME} template={DEFAULT_TEMPLATE_ID} />
            </div>
          </div>
          <div className="absolute bottom-0 left-4 right-4 rounded-xl border border-line bg-white p-3 shadow-lg sm:left-8 sm:right-8">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-accent" />
              <p className="text-[12px] font-semibold">Safety net on</p>
              <span className="badge badge-accent ml-auto text-[9.5px]">
                No invented metrics
              </span>
            </div>
            <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
              New numbers or names in a suggestion get flagged before you apply it.
            </p>
          </div>
        </Reveal>
      </section>

      <section id="scores" className="border-y border-line bg-white py-16">
        <div className="mx-auto max-w-6xl px-5">
          <Reveal>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">
              Two scores, clearly scoped
            </p>
            <h2 className="mt-3 max-w-2xl font-serif text-[32px] font-semibold leading-tight sm:text-[38px]">
              Two honest scores. Never one made-up number.
            </h2>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
              Most tools show a single “ATS score” even when they have no job description. SmartCV
              splits the question in two and shows its math.
            </p>
          </Reveal>

          <div className="relative mt-8 grid gap-5 md:grid-cols-2">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 z-10 hidden -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line bg-white p-2 shadow-md md:grid"
            >
              <Plus size={16} className="text-accent" />
            </span>
            <Reveal className="card card-hover p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-serif text-[22px] font-semibold">Format Score</h3>
                <span className="badge badge-accent">
                  Always shown
                </span>
              </div>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
                Does this PDF survive machine extraction? Reading order, contact details, section
                headings, parseable dates, content depth, quantified results, action verbs and
                bullet length.
              </p>
              <dl className="mt-4 space-y-2 text-[12.5px]">
                <div className="flex gap-2">
                  <dt className="w-28 shrink-0 font-semibold">Needs a JD?</dt>
                  <dd className="text-ink-soft">No</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-28 shrink-0 font-semibold">Comes from</dt>
                  <dd className="text-ink-soft">Plain Python checks — no LLM</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-28 shrink-0 font-semibold">Shown when</dt>
                  <dd className="text-ink-soft">As soon as a resume exists</dd>
                </div>
              </dl>
            </Reveal>

            <Reveal delay={100} className="card card-hover p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-serif text-[22px] font-semibold">Job Match Score</h3>
                <span className="badge badge-muted">
                  Only with a JD
                </span>
              </div>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
                Required keyword overlap, skills coverage, title match, section completeness, date
                consistency and quantified impact against this specific posting.
              </p>
              <dl className="mt-4 space-y-2 text-[12.5px]">
                <div className="flex gap-2">
                  <dt className="w-28 shrink-0 font-semibold">Needs a JD?</dt>
                  <dd className="text-ink-soft">Yes</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-28 shrink-0 font-semibold">Comes from</dt>
                  <dd className="text-ink-soft">Plain Python checks — no LLM</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-28 shrink-0 font-semibold">Shown when</dt>
                  <dd className="text-ink-soft">Only after you paste a JD</dd>
                </div>
              </dl>
            </Reveal>
          </div>

          <p className="mt-5 text-[12.5px] text-ink-soft">
            If there is no job description, there is no Job Match Score. That is on purpose.
          </p>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-5 py-16">
        <Reveal>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">How it works</p>
          <h2 className="mt-3 font-serif text-[32px] font-semibold leading-tight sm:text-[38px]">
            Four steps. No wizard interrogation.
          </h2>
        </Reveal>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <Reveal key={step.title} delay={i * 70} className="card card-hover group p-5">
              <div className="flex items-center justify-between">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-ink text-white transition-transform duration-200 group-hover:scale-110">
                  <step.icon size={17} />
                </span>
                <span className="font-serif text-[26px] font-semibold text-accent/35">0{i + 1}</span>
              </div>
              <h3 className="mt-4 text-[14px] font-bold">{step.title}</h3>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">{step.body}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="features" className="border-y border-line bg-white py-16">
        <div className="mx-auto max-w-6xl px-5">
          <Reveal>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">Features</p>
            <h2 className="mt-3 font-serif text-[32px] font-semibold leading-tight sm:text-[38px]">
              Built to be honest, not clever.
            </h2>
          </Reveal>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature, i) => (
              <Reveal key={feature.title} delay={i * 60} className="card card-hover group p-5">
                <span className={`grid h-9 w-9 place-items-center rounded-lg ${FEATURE_TONES[i % FEATURE_TONES.length]} transition-transform duration-200 group-hover:scale-110`}>
                  <feature.icon size={17} />
                </span>
                <h3 className="mt-4 text-[14px] font-bold">{feature.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">{feature.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">Templates</p>
              <h2 className="mt-3 font-serif text-[32px] font-semibold leading-tight sm:text-[38px]">
                150 templates. Full control.
              </h2>
            </div>
            <p className="max-w-md text-[13.5px] leading-relaxed text-ink-soft">
              Five layouts × ten colour palettes × three heading styles. Pick any design, switch
              fonts, change the accent, and move any section up or down. Four representative styles:
            </p>
          </div>
        </Reveal>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TEMPLATE_CARDS.map((t, i) => (
            <Reveal key={t.kind} delay={i * 80} className="card card-hover p-5">
              <TemplateThumb kind={t.kind} accent={t.accent} soft={t.soft} />
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[14px] font-bold">{t.name}</h3>
                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-soft">
                  {t.note}
                </span>
              </div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">{t.blurb}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="pricing" className="border-y border-line bg-white py-16">
        <div className="mx-auto max-w-4xl px-5 text-center">
          <Reveal>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">Pricing</p>
            <h2 className="mt-3 font-serif text-[32px] font-semibold leading-tight sm:text-[38px]">
              Free for everyone. No trial timer.
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
              SmartCV is open source. Every feature, including watermark-free PDF export, is free.
              Bring a free Groq key for full AI rewrites, or use the built-in local engine.
            </p>
          </Reveal>

          <div className="mt-8 grid gap-4 text-left sm:grid-cols-2">
            <Reveal className="card card-hover p-6">
              <p className="font-serif text-[20px] font-semibold">Builder</p>
              <p className="mt-1 text-[32px] font-semibold">$0</p>
              <p className="text-[12px] text-ink-soft">forever</p>
              <ul className="mt-4 space-y-2 text-[12.5px] text-ink-soft">
                {[
                  "Unlimited resumes and exports",
                  "150 templates, section reordering and LaTeX export",
                  "AI Builder chat, ATS paste test and Parser X-Ray",
                  "Cover letter drafts",
                  "No account, no watermark",
                ].map((item) => (
                  <li key={item} className="flex gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-accent" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link href="/builder" className="btn btn-primary mt-5 w-full py-2.5 text-[13px]">
                Open the builder
              </Link>
            </Reveal>

            <Reveal delay={100} className="card card-hover p-6">
              <p className="font-serif text-[20px] font-semibold">Self-host</p>
              <p className="mt-1 text-[32px] font-semibold">$0</p>
              <p className="text-[12px] text-ink-soft">MIT license</p>
              <ul className="mt-4 space-y-2 text-[12.5px] text-ink-soft">
                {[
                  "Run it on your own machine",
                  "Your own API key or local model",
                  "No vendor between you and your resume",
                  "Read and change every prompt",
                  "Contributions welcome",
                ].map((item) => (
                  <li key={item} className="flex gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-accent" />
                    {item}
                  </li>
                ))}
              </ul>
              <a
                href={GITHUB}
                target="_blank"
                rel="noreferrer"
                className="btn btn-ghost mt-5 w-full py-2.5 text-[13px]"
              >
                View the source
              </a>
            </Reveal>
          </div>

          <p className="mt-5 text-[12px] text-ink-soft">
            No fake countdowns, no surprise paywall at export. If that changes, it will be on this page
            first.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 text-center">
        <Reveal>
          <h2 className="font-serif text-[32px] font-semibold leading-tight sm:text-[40px]">
            Tailor the resume you already have.
          </h2>
          <p className="mt-3 text-[14px] text-ink-soft">
            No sign-up. No watermark. No invented claims.
          </p>
          <Link href="/builder" className="btn btn-primary mt-6 px-6 py-3 text-[14px]">
            Open the builder <ArrowRight size={16} />
          </Link>
        </Reveal>
      </section>

      <footer className="border-t border-line bg-paper-2/70 py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-5 text-[12px] text-ink-soft">
          <span className="font-serif text-[15px] font-semibold text-ink">SmartCV</span>
          <span>MIT · Next.js + FastAPI + LangGraph</span>
          <span className="flex-1" />
          <a href={GITHUB} target="_blank" rel="noreferrer" className="font-semibold hover:text-ink">
            GitHub
          </a>
          <span>Resume data stays in your browser. API keys are sent per request and never stored.</span>
        </div>
      </footer>
    </main>
  );
}
