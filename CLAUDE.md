# Tutorial.com: working notes for Claude Code

This is the Air University BS-SE final-year project. Tutorial.com is a programming-course video platform with AskTutor AI and multilingual subtitles.

There are four roles:
- **Student**
- **Tutor** (a Tutor is also a Student)
- **Content Checker**
- **Admin**

The private repository is `Babar-Malik-18/tutorial-com`.

## Start every task here
1. Read this file and `docs/DEV_STATUS.md`. DEV_STATUS has the current state and the next task.
2. Open only the source files the task touches. Use `git log` and `git diff` instead of asking the user again.
3. Implement, then run lint, the relevant tests and the build (see Verify below).
4. Update `docs/DEV_STATUS.md` at each milestone, and commit to `develop`.

## Source of truth and scope
- **SRS/SDS V4 Final** (the `.docx` and `.pdf` in the root) is authoritative. Read only the section a task needs, and cite FR IDs (e.g. `M3-FE-4`) in code comments and commits.
- The mockups in `Frontend Mockups/` are a **visual reference only**.
- **Never modify, move or rename** the SRS/SDS or the mockups without the user's approval.
- **Excluded from scope:** homework, quizzes, exams, certificates, live classes, the Subscribe feature, and learning-style memory. Progress tracking **is** in scope.
- Don't invent requirements. Record ambiguities in DEV_STATUS under "Open questions".
- **Working assumptions** (plan decisions D1–D21):
  - The Checker *recommends*; the Admin *decides*, and may publish only after a Checker Approve (D3).
  - Money is USD in integer cents (`amountMinor`).
  - Card payments are a sandbox only.
  - Status vocabulary: `Draft → Submitted → WithChecker → AwaitingAdmin → Published | Rejected`.

## Stack (installed versions)
- **Monorepo:** `frontend/` (Next.js), `backend/api/` (Express 5, Mongoose 9, MongoDB Atlas) and `backend/language/` (Flask). `docker compose up` at the root runs all three.
- **Web:**
  - Next.js 16.5, App Router, **JavaScript** (no TypeScript), with `cacheComponents` and `partialPrefetching`.
  - React 19, Tailwind 4 (`@theme` tokens in `src/app/globals.css`), lucide-react icons.
- **Tests:** Vitest 5, jsdom and Testing Library (`frontend/tests`). ESLint 10 with a flat config.
- **Node 24.**

## Architecture conventions (`frontend/src`)
- **Routes:**
  - `app/(auth)` holds login and signup.
  - `app/(student)` holds `/`, `/explore`, `/courses/[courseId]`, `/checkout`, `/dashboard` and `/my-courses`.
  - `app/studio` is the Tutor area, `app/checker` the Checker area and `app/admin` the Admin area.
  - Every role layout is `AppShell area=…` plus `RequireRole`. Navigation lives in `components/layout/navigation.js`.
- **Data:** UI code imports `api` from `@/lib/api`, which is mock or http depending on `NEXT_PUBLIC_API_MODE`. It never imports `src/mocks/data/*` directly.
  - The mock adapter persists to localStorage (`lib/storage/localStore`).
  - Every mock method also gets a matching `http` stub.
- **Client hooks** (`useSyncExternalStore`) live in `@/lib/hooks`, never in the adapter, so Server Components can still import `api`.
- **UI primitives:**
  - `components/ui/`: Button, Field (TextField, SelectField, Checkbox), Table (DataTable), display (Card, Badge, StatusPill, ProgressBar, Avatar, EmptyState, KpiCard, Skeleton, Alert, PageHeader), interactive (Tabs, Chip, Modal).
  - Reuse these before writing new ones.
- **Cache Components rules:**
  - Dynamic routes need `generateStaticParams`.
  - `useSearchParams` must sit inside `<Suspense>`.
  - No `dynamicParams`.
- **Validation** helpers live in `lib/validation.js`; redirects go through `safeRedirectPath`.
- **Errors:** throw `ApiError(code, message)`.

## Verify
- **Local Windows: Smart App Control blocks the native Next/rolldown binaries.** Never change that setting.
- Run lint, tests and the build in Docker: `node:24-bookworm-slim` with the volume `tcom-web-work` (see `frontend/README.md`, Troubleshooting).
- Commands, run from `frontend`: `npm run lint`, `npm test`, `npm run build`.
- GitHub Actions `Web CI` runs the same three on every push to `develop`.

## Git and safety rules
- Work on `develop`. **`main` only receives approved phase releases.** Never merge PR #1 yourself.
- Use Conventional Commits in meaningful milestones. Never rewrite history or force-push.
- **Don't create extra branches.**
- Never commit secrets or `.env` files. Only `.env.example` is committed.
- No paid services, deployments or hosting.
- The repository is public (the owner's decision, 2026-12-12). Never change its visibility, Pages settings or collaborators without approval.
- Never share the user's email with outside services.

## Working style (limited usage budget)
- Implementation comes first. Don't repeat audits, reread whole documents or run web searches unless there's a real compatibility issue.
- Don't spawn subagents for simple work.
- Keep output short: no long reports, and no dumping whole files or large logs.
- Before context fills up, save progress to `docs/DEV_STATUS.md`.
