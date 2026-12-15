<p align="center">
  <img src="assets/smartcv-banner.svg" alt="SmartCV: Zero-hallucination AI resume builder and tailoring workspace" width="100%">
</p>

## Project Structure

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
├─ assets/
│  └─ smartcv-banner.svg       # README banner
├─ .github/workflows/ci.yml
├─ CONTRIBUTING.md
├─ LICENSE                     # MIT
└─ README.md
```

## API Reference

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/import-text` | Structure pasted resume text |
| `POST` | `/api/tailor` | Run the tailoring pipeline |
| `POST` | `/api/score` | Format Score + optional Job Match Score (JD profile included) |
| `POST` | `/api/export-latex` | Overleaf-ready `.tex` file built from the resume |
| `POST` | `/api/export-pdf` | Real A4 `.pdf` download built from the resume and design settings |
| `POST` | `/api/ai-builder` | AI Builder chat: questions, links prompt, and draft descriptions |
| `POST` | `/api/ai-command` | One command → reviewable edits (summary, skills, bullets, order, style) |
| `POST` | `/api/cover-letter` | Grounded cover letter draft |
| `POST` | `/api/parse-pdf` | Parser X-Ray: raw extracted PDF text |
| `POST` | `/api/fetch-jd` | Best-effort fetch and strip of a posting URL |

## Deployment (Vercel)

Deploy the app as two separate Vercel projects from the same repository: the API first, then the
web app.

### 1. API Project (`services/api`)

1. In Vercel, select **Add New → Project** and choose this repository.
2. Set **Root Directory** to `services/api`. Vercel detects FastAPI from `requirements.txt` and
   `index.py` (which exposes `app` from `app/main.py`). No build command is needed.
3. Add these environment variables:
   - `GROQ_API_KEY` — optional server key. Without it, users can paste their own key in Settings.
   - `CORS_ORIGINS` — the frontend URL. This can be added after step 2 and the project redeployed.
4. Deploy, then copy the project URL (for example, `https://smartcv-api.vercel.app`). Confirm
   `https://<api-url>/api/health` returns `{"status":"ok"}`.

### 2. Web Project (`apps/web`)

1. In Vercel, select **Add New → Project** and choose the same repository.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js automatically (build command:
   `next build`).
3. Add this environment variable:
   - `NEXT_PUBLIC_API_URL` — the API project URL from step 1 (no trailing slash).
4. Deploy, then copy the frontend URL (for example, `https://smartcv.vercel.app`).

### 3. Connect the Two Projects

1. Open the API project's **Settings → Environment Variables**.
2. Set `CORS_ORIGINS` to the frontend URL. Add preview URLs as a comma-separated list if needed,
   for example: `https://smartcv.vercel.app,https://smartcv-git-main-you.vercel.app`.
3. Redeploy the API project.

**Notes:**

- `NEXT_PUBLIC_API_URL` is read at build time; redeploy the web project after changing it.
- `services/api/.env` is not uploaded to Vercel — set real values in the Vercel dashboard.
- **Database:** not required. Resumes live in the browser. If accounts are added later, keep the
  schema boundary in `services/api/app/models.py`.
- **Other Python hosts:** `services/api` also runs on Fly.io, Render, or a VPS with
  `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Set `GROQ_API_KEY` and `CORS_ORIGINS`
  accordingly.

## Troubleshooting

**The page loads without styles.**
Stop the dev server, delete `apps/web/.next`, then run `npm run dev` again. Avoid running
`npm run build` while `next dev` is running — both write to `.next`, and the dev server can end up
serving a stylesheet that no longer exists.

**Groq says "model not found."**
Choose a model that your key can access in the builder's Settings tab. The list of available
models lives in `apps/web/lib/types.ts`, and the default model is set in
`services/api/app/models.py`.

## Honesty Rules for AI-Generated Content

These are product rules, not suggestions:

1. Never add a number, metric, employer, product, tool, or title that is not in the original text.
2. Never claim a job-description skill the candidate did not already list.
3. Preserve the original facts and tense. No first person.
4. Show every edit as a reviewable diff. Never blind-apply a change.
5. If no safe improvement exists, return the original text unchanged.

The prompts that enforce these rules are in `services/api/app/services/agent.py` and
`cover_letter.py` — open source by design, so anyone can read exactly what the model is told.

## Contributing

Contributions are welcome and encouraged — this is an open-source project, and pull requests, bug
reports, and feature ideas from the community are what keep it moving forward.

- 🐛 **Found a bug or rough edge?** Open an issue describing what happened and how to reproduce it.
- 💡 **Have an idea** for a new template, score, or AI command? Open an issue to discuss it before
  starting work, so effort isn't duplicated.
- 🔧 **Ready to submit code?** See [CONTRIBUTING.md](CONTRIBUTING.md) for setup instructions, coding
  conventions, and the pull request process.

No contribution is too small — typo fixes and documentation improvements are just as welcome as
new features.

## Credits

The feature direction is informed by the excellent open-source
[Resume Matcher](https://github.com/srbhr/Resume-Matcher) project (master resume, ATS check,
templates). SmartCV is an independent implementation with a smaller scope: a browser-first
builder, two clearly scoped scores, and a reviewable tailoring loop.

## License

MIT — see [LICENSE](LICENSE).
