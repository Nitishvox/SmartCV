# How SmartCV works

This document explains the whole app in plain words: the resume data, the AI
parts, the scoring, the templates and exports, and why each choice was made.
Read it before you change the code.

---

## 1. What the app does

SmartCV is a resume builder and job-tailoring workspace.

1. You add or import your resume.
2. You paste a job description (JD).
3. The app scores your resume in two separate ways, suggests edits, and lets
   you review each edit before it lands.
4. You pick a design from 150 templates, reorder or hide sections, and change
   the spacing, font, headings and colour.
5. You download a real PDF file, a LaTeX `.tex` file for Overleaf, or a cover
   letter.

There is no account. There is no database. Your resume lives in your browser.

---

## 2. Repository layout

```
apps/web                 Next.js 15 app (React 19, TypeScript, Tailwind v4)
  app/page.tsx           Landing page
  app/builder/page.tsx   The builder: all state, tabs, download actions
  app/layout.tsx         Root layout (fonts, metadata)
  components/
    ResumeCanvas.tsx     Renders any template for preview and print
    builder/*.tsx        One file per builder tab
  lib/
    types.ts             Shared TypeScript types (mirror of models.py)
    api.ts               Thin fetch wrapper for the API
    resume.ts            Resume helpers (sample, empty, bullets)
    templates.ts         150 templates + design settings data
services/api             FastAPI app (Python 3.11+)
  index.py               Vercel entry point (re-exports app from app.main)
  app/main.py            App setup, CORS, dotenv loader
  app/routers/agent.py   All HTTP endpoints
  app/models.py          Pydantic request/response models
  app/services/
    ats.py               Scoring and JD parsing (no AI)
    safety.py            Deterministic guard against invented facts
    agent.py             LangGraph tailoring pipeline
    import_parser.py     Resume text parser (no AI path)
    ai_builder.py        AI Builder chat coach
    ai_command.py        AI command bar
    cover_letter.py      Cover letter writer
    latex_export.py      Overleaf `.tex` export
    pdf_export.py        A4 `.pdf` export (ReportLab)
    ai_builder.py, ai_command.py, cover_letter.py, agent.py all call Groq.
docs/ARCHITECTURE.md     This file
```

Two servers run in development:

- `apps/web` on `http://localhost:3000`
- `services/api` on `http://127.0.0.1:8000`

`apps/web/lib/api.ts` reads the API base URL from `NEXT_PUBLIC_API_URL`
(default `http://localhost:8000`).

---

## 3. The resume structure (the most important part)

Every feature reads and writes one shape: `Resume`. It is defined twice, once
in `services/api/app/models.py` (Pydantic) and once in
`apps/web/lib/types.ts` (TypeScript). Keep the two in sync when you add a
field.

```json
{
  "name": "",
  "title": "",
  "email": "",
  "phone": "",
  "location": "",
  "linkedin": "",
  "summary": "",
  "skills": ["Python", "FastAPI"],
  "experience": [
    {
      "id": "role-1",
      "role": "Backend Engineer",
      "company": "Acme",
      "location": "Austin, TX",
      "start": "Jan 2022",
      "end": "Present",
      "bullets": ["Built REST APIs in Python", "Hidden master bullet"],
      "hidden_bullets": [1]
    }
  ],
  "education": [
    {
      "id": "edu-1",
      "school": "State University",
      "degree": "BSc",
      "field": "Computer Science",
      "start": "2018",
      "end": "2022",
      "notes": ""
    }
  ]
}
```

### Why this shape

- **Flat and plain.** Every field is a string, a list of strings, or a list of
  small objects. An ATS reads plain text, so the data has no nested styling or
  rich text. The same data feeds scoring, AI prompts, templates and exports.
- **`hidden_bullets` holds bullet indexes, not bullet text.** One experience
  list is your **master resume**. For one application you can hide a bullet;
  for the next one you show it again. Hidden bullets stay in the data, but
  every part of the app treats them as not present:
  - `visible_bullets()` in `ats.py` filters them out.
  - `resume_text()` (used for scores and AI context) skips them.
  - The tailoring pipeline never rewrites them.
  - The LaTeX and PDF exports leave them out.
  - The live preview and the print view hide them.
- **Section order is not in `Resume`.** The resume has four fixed sections
  (Summary, Skills, Experience, Education). Their order, visibility and look
  live in a separate `DesignSettings` object. Content and design stay apart,
  so changing a template never changes your facts, and an AI edit never
  changes your layout by accident.
- **IDs on roles and education** (`id`) let React key each row and let edits
  target one row.

### Design settings

```ts
interface DesignSettings {
  sectionOrder: ("summary" | "skills" | "experience" | "education")[];
  hiddenSections: ("summary" | "skills" | "experience" | "education")[];
  density: "compact" | "normal" | "relaxed";
  font: "auto" | "serif" | "sans";
  heading: "auto" | "rule" | "band" | "caps";
  accent: "auto" | "#0d5c4a";   // "auto" means use the template palette
}
```

`"auto"` means "follow the template". A fixed value overrides the template.

### Where data is stored

Everything that is user state is in browser `localStorage`:

| Key | Content |
|---|---|
| `smartcv-resume` | The `Resume` JSON |
| `smartcv-jd` | The pasted job description |
| `smartcv-template` | The chosen template id |
| `smartcv-design` | The `DesignSettings` JSON |
| `smartcv-groq` | Optional browser Groq key |
| `smartcv-model` | The chosen Groq model |
| `smartcv-ai-chat` | AI Builder chat messages |
| `smartcv-cover` | The last cover letter |

No resume data is saved on the server. A request carries the data it needs,
and the server answers. That is why there is no login.

---

## 4. Request flow

```
Browser (Next.js)                         FastAPI
  builder/page.tsx  ── JSON POST ──────►  router/agent.py
  holds resume +                           calls one service
  design in state                          returns JSON (or a PDF file)
       ▲                                         │
       └──────────── JSON / PDF ────────────────┘
```

- All endpoints are `POST` except `/api/health`. Bodies are JSON, except
  `/api/parse-pdf` which takes a PDF file upload.
- `apps/web/lib/api.ts` wraps every call. It throws the server's `detail`
  message as an `Error` when a response is not OK, and the builder shows that
  message in the red banner.
- API endpoints:

| Endpoint | Service | AI? |
|---|---|---|
| `GET /api/health` | — | No |
| `POST /api/score` | `ats.py` | No |
| `POST /api/tailor` | `agent.py` LangGraph | Yes, optional |
| `POST /api/import-text` | `agent.py` `structure_resume` | Yes, optional |
| `POST /api/ai-builder` | `ai_builder.py` | Yes, optional |
| `POST /api/ai-command` | `ai_command.py` | Yes, optional |
| `POST /api/cover-letter` | `cover_letter.py` | Yes, optional |
| `POST /api/export-latex` | `latex_export.py` | No |
| `POST /api/export-pdf` | `pdf_export.py` | No |
| `POST /api/parse-pdf` | `pypdf` | No |
| `POST /api/fetch-jd` | `httpx` + regex strip | No |

---

## 5. AI architecture

### Provider and key handling

- The only model provider is **Groq**, called through LangChain's `ChatGroq`.
- The default model is `qwen/qwen3.8-27b` (`DEFAULT_MODEL` in `models.py`).
  Users can pick another model from `GROQ_MODELS` in `types.ts`.
- A key can come from two places, checked in this order:
  1. `groq_api_key` in the request body (the browser key from Settings).
  2. `GROQ_API_KEY` in the server environment (`services/api/.env`, loaded by
     `_load_dotenv()` in `main.py`).
- Every AI service accepts a missing key. It then runs a **local fallback**
  written in plain Python and sets `mode: "local-fallback"`. The same fallback
  runs when a Groq call fails (network, quota, bad JSON). The app never
  crashes because of the model.
- Each response says which path ran: `mode` is `"groq"` or
  `"local-fallback"`. The UI shows this, so the user knows if AI was used.

### The tailoring pipeline (`agent.py`)

`POST /api/tailor` runs a small LangGraph `StateGraph`:

```
extract_jd → gap_analysis → rewrite_bullets → safety_verify → score → END
```

1. `extract_jd` — plain code. Pulls the job title and skills from the JD.
2. `gap_analysis` — plain code. Compares the resume to the JD; lists matched
   and missing keywords.
3. `rewrite_bullets` — with a key: one Groq call with a fixed system prompt
   and a JSON output parser. It sends the JD, skills list and every visible
   bullet with an id (`e0b1` = role 0, bullet 1). Without a key: `_local_rewrite`
   only tightens weak openers ("Responsible for …" → the action verb).
4. `safety_verify` — plain code. Runs `safety.check()` on every suggestion.
5. `score` — plain code. Records the step; the scores are then computed by
   `ats.py` in `run_agent()`.

Why a graph with fixed edges instead of a free agent that picks tools? A
resume rewrite has a known, short sequence. Fixed steps are easier to test,
cheaper (one model call), and cannot loop or go off-task. The model only
writes bullet text; it never chooses what to do next.

### Safety net (`safety.py`)

`safety.check(original, suggested, allowed_extra)` is deterministic Python.
It compares the AI text with the original and flags:

- new tool names from `KNOWN_TOOLS` (unless the tool is already in the
  original or in the user's skills list),
- new title words ("senior", "lead", "manager", …),
- first-person wording ("I", "my", "we"),
- new numbers or percentages,
- new multi-word proper names,
- text much longer than the original.

A flagged suggestion is still shown, but with a warning list and a
"verify before applying" note. The rule behind it: **the AI may rephrase your
work; it may not invent your work.**

### AI Builder (`ai_builder.py`)

`POST /api/ai-builder` is a chat coach. It sends the system prompt, the
visible resume text, the JD and the last 16 chat messages to Groq.
The prompt tells the model to:

- use only facts from the resume and the chat,
- ask 2–3 short questions about tools used, results, team size and links
  (LinkedIn, GitHub, portfolio),
- ask about missing job skills ("have you used this?") instead of claiming
  them,
- draft 1–3 bullets from the user's own details,
- never say it changed the resume.

The local fallback asks deterministic questions built from the JD gap and
drafts bullets by cleaning up the user's sentences. The reply is text only;
the user copies or applies it in the builder. The chat is stored in
`smartcv-ai-chat`.

### AI command bar (`ai_command.py`)

`POST /api/ai-command` turns one plain command ("fill my page", "move
education up", "use a navy accent") into a list of **actions**. The browser
shows each action with an **Apply** button. Nothing changes until the user
clicks. Action kinds:

- writing: `summary`, `title`, `contact`, `skills`, `bullet`
- rules: `section_order`, `hidden_sections`, `density`, `font`, `heading`,
  `accent`

Guards, in order:

1. The system prompt allows only JSON with the listed kinds, uses only resume
   facts, and asks a question instead of inventing missing information.
2. `_sanitize()` keeps at most 6 valid actions and drops anything that breaks
   the rules:
   - a skill is kept only if the resume text already shows it and it is not
     already listed (dropped skills become a warning),
   - `summary`, `title` and `bullet` go through `safety.check()`,
   - order and hidden lists are filled with the missing sections so no
     section disappears,
   - invalid values are dropped.
3. `_with_mechanical()` always adds the rule-based edits that the local engine
   found for the command (order, hide/show, spacing, font, heading, accent),
   even if the model forgot them. A command like "move education up" is a
   rule, not a writing task, so it must always work.
4. "Fill my page" always forces `density: compact`, whatever the model chose.

The local fallback in the same file handles the common commands without a
key. It builds everything from resume facts.

### Import (`import-text`, `structure_resume`)

Pasted text or text extracted from a PDF becomes a `Resume`.

- No key: `import_parser.py`, a deterministic line parser. It finds contact
  details, headings (Summary, Experience, Education, Skills, …), date ranges,
  roles, schools and bullets. It copies facts and never invents them.
- With a key: Groq extracts the same JSON shape at `temperature=0.0`, told to
  copy facts verbatim.
- Either path may fail; the code falls back to the parser and returns a
  `mode` and `warnings`. The user reviews the result in the Content tab.

### Cover letter (`cover_letter.py`)

One Groq call at `temperature=0.3` with a 150–230 word, three-paragraph
system prompt that uses only resume facts. On any error it returns the local
template built from the user's own role, summary and matched skills.

### Prompt rules (why they look like that)

Every system prompt repeats the same hard rules: use only given facts, never
invent numbers/tools/links, ask when information is missing, plain text only,
no first person, do not claim to have changed the resume. These prompts are
the first layer of defence. `safety.py` and `_sanitize()` are the second
layer, because a prompt alone cannot guarantee honesty.

---

## 6. Scoring (`ats.py`) — plain code, no AI

The app splits the usual "ATS score" into two scores, because they answer
different questions.

### Format Score (no JD needed) — 8 checks, weights sum to 100

| Check | Weight | What it looks at |
|---|---|---|
| Contact details | 15 | Email and phone present |
| Standard section headings | 15 | Summary, Skills, Experience, Education present |
| Parseable dates | 15 | Roles have a start or end date |
| Content depth | 15 | Word count of visible text (aim 250–650) |
| Plain-text skills | 10 | At least 8 skills listed as plain text |
| Quantified results | 10 | Share of bullets with a number, %, or $ |
| Strong bullet openings | 10 | Share of bullets without "Responsible for" style openers |
| Readable bullet length | 10 | Share of bullets with 6–35 words |

### Job Match Score (JD required) — 6 checks, weights sum to 100

| Check | Weight | What it looks at |
|---|---|---|
| Keyword coverage | 35 | Share of JD skills found anywhere on the resume |
| Skills coverage | 20 | Share of JD skills in the Skills list |
| Title alignment | 15 | Share of job-title words found on the resume |
| Section completeness | 10 | The four sections exist |
| Date consistency | 10 | Roles have dates |
| Quantified impact | 10 | Share of bullets with numbers |

### JD profile parsing

`extract_jd_profile(jd)` reads the job title, seniority word, years asked,
and splits skills into **required** and **preferred**. Skills that first
appear after a line like "Nice to have", "Preferred" or "Bonus" count as
preferred. Skills use aliases: "Postgres", "K8s" and "JS" map to one
canonical name via the alias table. If no known skill is found, the 12 most
frequent long words become keywords.

Why plain code for scoring? A score must be repeatable. The same resume and
JD must give the same number every time, and the breakdown must show exactly
what caused it. An LLM cannot promise that. The model is used only for
writing suggestions, which the user reviews.

---

## 7. Templates, design and exports

### 150 templates from data

`apps/web/lib/templates.ts` builds all templates from three lists:

- 5 layouts: `single`, `sidebar`, `banner`, `timeline`, `latex`
- 10 palettes: accent colour, soft colour, default font
- 3 heading styles: `rule`, `band`, `caps`

5 × 10 × 3 = 150. Each template has an id like
`t-sidebar-navy-rule`. Old ids (`single`, `double`, `timeline`, `latex`) map to
new ids in `LEGACY_TEMPLATE_IDS`.

`components/ResumeCanvas.tsx` is the only renderer. It takes the resume, the
template id and the design settings, and picks one of five layout components.
The same component draws the live preview and the print target (`#resume-print`).
So adding a template means adding data, not another component.

### Exports

| Export | File | How it is made |
|---|---|---|
| PDF | `.pdf` | `POST /api/export-pdf` builds an A4 PDF with ReportLab, using the layout, accent, heading style, font, density, section order and hidden sections. Built-in PDF fonts are used, so it works on Vercel. The browser saves the returned file. |
| Print fallback | browser print | If the API is offline, the button opens the print window and asks you to pick "Save as PDF". |
| Overleaf | `.tex` | `POST /api/export-latex` builds a classic single-column LaTeX file ("Jake's Resume" style) that compiles with pdfLaTeX. |
| Cover letter | `.txt` | Plain text from the Cover tab. |

Why two PDF paths? The server PDF is a real file download that every browser
saves, and its text is selectable, so ATS parsers can read it. The print path
keeps export working with no API. The PDF uses the same design settings as the
preview, but it is a server-side layout, not a screenshot, so small details
(letter spacing, full-bleed header) can differ slightly from the browser view.
The `.tex` export is intentionally the classic single-column Overleaf look,
not a copy of the chosen template.

---

## 8. Why these choices

- **No account, no server storage.** Resume data is personal. Keeping it in
  `localStorage` means there is nothing to leak and no sign-up wall.
- **Review before apply.** Every AI change is a suggestion with an Apply
  button. The AI never writes to the resume by itself.
- **Deterministic where trust matters.** Scores, the safety check, the command
  sanitiser and the no-key fallbacks are plain Python. Tests can pin their
  behaviour.
- **Works without a key.** A free Groq key gives full AI; without one, the app
  still scores, tails locally, imports, commands and exports.
- **No invented claims.** Honesty is the product promise, so it is enforced in
  code (rules, sanitiser, safety check), not only in the prompt.
- **Two Vercel projects.** `apps/web` (Next.js) and `services/api` (FastAPI).
  FastAPI on Vercel needs an entry point named `index.py` that exposes `app`,
  which is why `services/api/index.py` exists.

---

## 9. Settings, tests and deployment

- **Server env** (`services/api/.env`, gitignored):
  `GROQ_API_KEY` (optional), `CORS_ORIGINS` (comma-separated frontend URLs).
- **Web env**: `NEXT_PUBLIC_API_URL` (API base URL, set at build time).
- **CORS** exposes `Content-Disposition` so the browser can read the PDF file
  name.
- **Tests**: `cd services/api && ../../.venv/Scripts/python -m pytest -q`
  (37 tests). Tests that must stay offline call
  `monkeypatch.delenv("GROQ_API_KEY")`, because `.env` may hold a real key.
- **Typecheck**: `cd apps/web && npx tsc --noEmit`.
- **Deployment**: see the Deployment section in `README.md`. Deploy the API
  first, copy its URL, then deploy the web app with `NEXT_PUBLIC_API_URL`, then
  set `CORS_ORIGINS` on the API and redeploy it.

---

## 10. Known limits

- The PDF is built on the server with built-in fonts (Helvetica and Times).
  It mirrors the layout and palette, but not every CSS detail of the preview.
- A very long sidebar resume stacks into one column in the PDF instead of
  overflowing one page.
- If the API is offline, the PDF button uses the print window instead of a
  file download.
- The local import parser is line-based; unusual resume layouts need review.
- AI features depend on Groq; when Groq fails, the app falls back to the local
  engine and says so in `warnings`.
- No database and no multi-device sync. Clearing browser storage clears the
  resume.
