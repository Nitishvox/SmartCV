# Contributing to SmartCV

Thanks for helping. SmartCV is a small, honest tool: a resume builder that never invents claims and
never hides a score behind a paywall. Keep changes in that spirit.

## Set up

```bash
# Backend
cd services/api
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend (second terminal)
cd apps/web
npm install
npm run dev
```

Open http://localhost:3000.

## Before you open a PR

Run the same checks as CI:

```bash
cd services/api && pytest -q
cd apps/web && npm run typecheck && npm run build
```

## Product rules

1. **No invented claims.** Any AI suggestion must be grounded in the user's original text. The
   safety net in `services/api/app/services/safety.py` is the backstop; do not weaken it.
2. **Two scores, clearly scoped.** Format Score never needs a JD. Job Match Score never appears
   without one. Do not merge them into a single number.
3. **No paywall at export.** The PDF is free and watermark-free.
4. **Reviewable edits.** AI changes arrive as before/after diffs the user accepts or rejects.
5. **The builder stays calm.** Animation belongs on the landing page, not in the editor.
6. **Plain code over LLM guesses** for scoring, parsing and safety checks.

## Good first issues

- Add a focused test for a scoring edge case in `services/api/tests/`.
- Improve a template's print spacing without changing the reading order.
- Add an empty state or keyboard improvement in the builder.
- Improve the local (no-key) polish rules without adding facts.
- Add a provider adapter behind the existing `ChatGroq` call site.

## Style

- TypeScript: strict mode, small components, no new dependencies without a reason.
- Python: type hints where useful, pure functions in `services/`, no hidden network calls in tests.
- CSS: Tailwind utilities plus the tokens in `apps/web/app/globals.css`. No tables for layout.
- Commit messages: one short sentence that says why.

## License

By contributing, you agree your work is released under the MIT license.
