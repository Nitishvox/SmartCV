# SmartCV

Open-source, zero-hallucination AI resume builder and tailoring workspace.

Paste a job description → a scoped LangGraph pipeline rewrites your own bullets against it →
every edit arrives as an inline **Before / After** diff you accept or reject →
a deterministic **safety net** flags anything the AI invented →
export a clean, watermark-free PDF.

No account. No fake score. No paywall at the last step.

## Why it is different

Most resume tools show one “ATS score” even when they have no job description. SmartCV splits the
question in two and shows the math:

| | Format Score | Job Match Score |
|---|---|---|
| **Needs a job description?** | No | Yes |
| **What it measures** | Does this PDF survive machine extraction — reading order, contact details, section headings, parseable dates, content depth, quantified results, strong bullet openings, readable bullet length | Required keyword coverage (with aliases like Postgres/K8s/JS), skills coverage, title match, section completeness, date consistency, quantified impact against this posting |
| **Where it comes from** | `services/api/app/services/ats.py` — plain Python | `services/api/app/services/ats.py` — plain Python |
| **When it is shown** | As soon as a resume exists | Only after a JD is pasted |

If there is no job description, there is no Job Match Score. That is on purpose.

Other deliberate choices:

- **Real Parser X-Ray** — upload a PDF and read the exact text an ATS extracts.
- **No invented claims** — `safety.py` flags new numbers, tools, titles and names in every suggestion.
- **Master resume with toggleable bullets** — hide a bullet for one application, keep it for the next.
- **150 editable templates** — 5 layouts (Single Column, Sidebar, Header Banner, Timeline, Overleaf)
  × 10 colour palettes × 3 heading styles. One React component renders every template for both
  the live preview and the print target. The **Design** tab adds full editability: move any
  section up or down, hide a section, change the font (serif/sans), heading style
  (rule/band/caps), accent colour (palette or custom) and text density (compact/normal/relaxed).
  Saved template ids from older versions still work.
- **Overleaf export** — the Overleaf layout has a matching `.tex` export in the **Overleaf** tab
  (classic single-column layout). Download it and compile on Overleaf with pdfLaTeX. Hidden
  bullets stay out of the `.tex`.
- **AI Builder chat** — a chat tab where an AI agent reads your resume and the job description,
  asks follow-up questions about the work you did, the results you got and the links to show
  (LinkedIn, GitHub, portfolio), then drafts bullet descriptions from your answers. Without a
  Groq key the built-in coach asks the same questions and drafts only from your own words. The
  agent never invents metrics, tools or links.
- **AI command bar** — type one command at the top of the builder and the agent turns it into
  reviewable edits: "fill my page", "write my summary", "add skills I already use", "make it one
  page", "move education up", "hide summary", "use a navy accent". Each edit shows a preview and
  an **Apply** button; nothing changes until you apply it. Skills are kept only when your resume
  text already shows them, and new numbers or names are flagged before you apply.
- **ATS job description paste test** — paste a posting in the Scores tab. SmartCV reads the job
  title, seniority, years asked, required skills and nice-to-have skills (before/after the
  "Preferred / Nice to have" heading), then shows matched and missing keywords with the weighted
  breakdown.
- **Grounded cover letter** — built from your resume and the posting; it may reuse your facts and
  matched skills, not invent stories.
- **Import that works without a key** — a deterministic parser pulls roles, dates, education and
  skills from pasted or PDF text. You review the extracted text before it replaces your resume.
- **Bring your own key** — a free Groq key enables full rewrites; the built-in local engine works
  with no key at all. Keys are sent per request and never stored server-side.

## Architecture

```
┌───────────────────────────┐        ┌────────────────────────────┐
│  Next.js (App Router)     │        │  FastAPI                   │
│  - landing page           │◄──────►│  routers/ · services/      │
│  - split-screen builder   │  HTTP  │  models.py                 │
│  - local-first state      │        │                            │
└──────────────┬────────────┘        └───────────────┬────────────┘
               │                                     │
               │                        ┌────────────┴─────────────┐
               │                        │ LangGraph pipeline       │
               │                        │ extract_jd → gap_analysis│
               │                        │ → rewrite_bullets →      │
               │                        │ safety_verify → score    │
               │                        └────────────┬─────────────┘
               │                                     │
               ▼                                     ▼
      Browser localStorage                 Groq (optional) / local engine
```

The pipeline is deliberately scoped: five honest steps, not a free-roaming agent. The two most
trusted features — scoring and the safety net — are plain deterministic code, not another LLM guess.

For the full picture — resume data shape, AI architecture, scoring weights, templates and export
paths, and why each choice was made — read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, lucide icons |
| Backend | FastAPI (Python 3.11+), LangGraph, LangChain `ChatGroq` |
| LLM | Groq (optional, user-supplied key per request) |
| PDF | Server-side A4 `.pdf` via ReportLab (same design settings as the preview), with browser print as fallback |
| Storage | Browser `localStorage` — no account, no server-side resume storage |

## Run it locally

Two terminals:

```bash
# Terminal 1 — Python API (:8000)
cd services/api
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

```bash
# Terminal 2 — Next.js app (:3000)
cd apps/web
npm install
npm run dev
```

Open http://localhost:3000 → **Open the builder**.

Optional: set `GROQ_API_KEY` in `services/api/.env` (gitignored), or paste a key in the builder's
**Settings** tab (stored only in your browser, sent per request). With a server key set, the
builder uses it for every AI call and you do not need to paste one.

### Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `apps/web/.env.local` | Python API base URL (default `http://localhost:8000`) |
| `GROQ_API_KEY` | `services/api/.env` | Optional server-side key; users can also send their own |
| `CORS_ORIGINS` | `services/api/.env` | Comma-separated allowed frontend origins |

## Tests and checks

```bash
# Backend — ATS scoring + JD paste test, LaTeX export, safety net, cover letter grounding
cd services/api && pytest -q

# Frontend — typecheck and production build
cd apps/web && npm run typecheck && npm run build
```

## Project layout

```
/
├─ apps/
│  └─ web/                     # Next.js app
│     ├─ app/                  # landing page + builder
│     ├─ components/           # resume canvas, scores, builder panels
│     └─ lib/                  # types, API client, resume helpers
├─ services/
│  └─ api/                     # FastAPI app
│     ├─ index.py              # Vercel entrypoint (exposes app)
│     ├─ vercel.json           # Vercel function settings
│     ├─ app/routers/          # HTTP endpoints
│     ├─ app/services/         # ats, safety, agent, cover letter
│     └─ tests/                # pytest
├─ .github/workflows/ci.yml
├─ CONTRIBUTING.md
├─ LICENSE                     # MIT
└─ README.md
```

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/import-text` | Structure pasted resume text |
| `POST` | `/api/tailor` | Run the tailoring pipeline |
| `POST` | `/api/score` | Format Score + optional Job Match Score (JD profile included) |
| `POST` | `/api/export-latex` | Overleaf-ready `.tex` file built from the resume |
| `POST` | `/api/export-pdf` | Real A4 `.pdf` download built from the resume + design settings |
| `POST` | `/api/ai-builder` | AI Builder chat: questions, links prompt and draft descriptions |
| `POST` | `/api/ai-command` | One command → reviewable edits (summary, skills, bullets, order, style) |
| `POST` | `/api/cover-letter` | Grounded cover letter draft |
| `POST` | `/api/parse-pdf` | Parser X-Ray: raw extracted PDF text |
| `POST` | `/api/fetch-jd` | Best-effort fetch + strip of a posting URL |

## Deployment (Vercel)

Deploy the app as two Vercel projects from the same repository: the API first, then the web app.

### 1. API project (`services/api`)

1. In Vercel: **Add New → Project**, choose this repository.
2. Set **Root Directory** to `services/api`. Vercel detects FastAPI from `requirements.txt` and
   `index.py` (which exposes `app` from `app/main.py`). No build command is needed.
3. Add these environment variables:
   - `GROQ_API_KEY` — optional server key. Without it, users can paste their own key in Settings.
   - `CORS_ORIGINS` — the frontend URL. You can add it after step 2, then redeploy.
4. Deploy and copy the project URL (for example `https://smartcv-api.vercel.app`).
   Check `https://<api-url>/api/health` returns `{"status":"ok"}`.

### 2. Web project (`apps/web`)

1. In Vercel: **Add New → Project**, choose the same repository.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js (build: `next build`).
3. Add this environment variable:
   - `NEXT_PUBLIC_API_URL` — the API project URL from step 1 (no trailing slash).
4. Deploy and copy the frontend URL (for example `https://smartcv.vercel.app`).

### 3. Connect them

1. Open the API project → **Settings → Environment Variables**.
2. Set `CORS_ORIGINS` to the frontend URL. Add preview URLs as a comma-separated list if you
   use them, for example `https://smartcv.vercel.app,https://smartcv-git-main-you.vercel.app`.
3. Redeploy the API project.

Notes:

- `NEXT_PUBLIC_API_URL` is read at build time. After you change it, redeploy the web project.
- `services/api/.env` is not uploaded to Vercel. Set real values in the Vercel dashboard.
- **Database** — not required. Resumes live in the browser. If you add accounts later, keep the
  schema boundary in `services/api/app/models.py`.
- **Other Python hosts** — `services/api` also runs on Fly.io, Render or a VPS with
  `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Set `GROQ_API_KEY` and `CORS_ORIGINS`.

## Troubleshooting

- **The page loads without styles.** Stop the dev server, delete `apps/web/.next`, then run
  `npm run dev` again. Do not run `npm run build` while `next dev` is running — both write to
  `.next`, and the dev server can then serve a stylesheet that does not exist.
- **Groq says “model not found”.** Pick a model your key can use in the builder's Settings tab.
  The list lives in `apps/web/lib/types.ts` and the default is in `services/api/app/models.py`.

## Honesty rules for AI changes

These are product rules, not suggestions:

1. Never add a number, metric, employer, product, tool or title that is not in the original text.
2. Never claim a job-description skill the candidate did not already list.
3. Keep the same facts and tense. No first person.
4. Show every edit as a reviewable diff. Never blind-apply.
5. If no safe improvement exists, return the original text unchanged.

The prompts are in `services/api/app/services/agent.py` and `cover_letter.py` — open source on
purpose, so you can read exactly what the model is told.

## Credits

The feature direction is informed by the excellent open-source
[Resume Matcher](https://github.com/srbhr/Resume-Matcher) project (master resume, ATS check,
templates). SmartCV is an independent implementation with a smaller scope: a browser-first builder,
two clearly scoped scores, and a reviewable tailoring loop.

## License

MIT — see [LICENSE](LICENSE).
