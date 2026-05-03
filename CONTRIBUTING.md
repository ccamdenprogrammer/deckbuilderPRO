# Contributing to DeckbuilderPRO

This project is built primarily through AI-assisted development sessions. The
workflow is structured around two files:

- [`MASTER_TODO.md`](./MASTER_TODO.md) — the single source of truth for what's
  done and what isn't.
- [`STARTUP_PROMPT.md`](./STARTUP_PROMPT.md) — the protocol every working session
  follows.

Read both before contributing.

---

## The session protocol (TL;DR)

1. Read `MASTER_TODO.md` and `deep-research-report.md`. Skim `ARCHITECTURE.md`.
2. Pick the highest-leverage unchecked item (rules in `STARTUP_PROMPT.md`, Step 2).
3. Tell the user (or note in your PR) which items you picked and why.
4. Do the work. Add tests if you touch generator/scoring/legality logic.
5. **Edit `MASTER_TODO.md` directly** to flip `[ ]` to `[x]` and append the
   structured completion-summary block underneath:

   ```
     - **Completed:** YYYY-MM-DD
     - **Summary:** ...
     - **Files touched:** ...
     - **Issues / gotchas:** ...
     - **Follow-ups added:** ...
   ```

6. Update `**Last updated:**` at the top of `MASTER_TODO.md`.
7. Commit the checklist update in the same commit as the code change.
8. Open a PR with a one-paragraph summary referencing the items you closed.

---

## Hard rules

- **Never delete a previous agent's completion summary.** They are the project
  history.
- **Never check off an item you didn't finish.** If something is partially done,
  add a sub-item for the finished part and check that off; leave the parent
  unchecked with a ⚠ suffix and a note explaining what's blocking it.
- **Never invent items that aren't in `MASTER_TODO.md` and silently start
  working on them.** Add them to the file first (in the right phase) so the
  history is honest.
- **Legality is deterministic.** Never let the LLM decide legality. See
  `ARCHITECTURE.md` for the full reasoning.

---

## Code conventions

- **Next.js App Router** for all new pages and API routes.
- **API route handlers** stay thin: auth check, Zod parse, call into a
  `src/lib/**` function, return `ok()` / let `handle()` catch `ApiError`.
- **Card data** is always read through `toCardView(prismaCard)` from
  `src/lib/cards.ts`. Don't parse JSON fields ad-hoc in routes.
- **Tailwind** classes live in JSX. Reusable patterns live in `globals.css`
  under `@layer components`.
- **No new npm dependencies** without a one-line justification in the PR
  description.
- **No comments that just describe what the code does.** Comments should explain
  *why* a non-obvious choice was made.

---

## Testing

Until the vitest harness lands (Phase 1.4), run:

```bash
npx tsc --noEmit
npm run lint
```

After Phase 1.4:

```bash
npm test
```

Generator and scoring changes **must** ship with regression tests.

---

## Commit messages

Reference the master-todo phase or item where it makes sense:

```
[Phase 1.4] filter generator pool to Standard-legal cards
```

Co-author lines are fine but not required.
