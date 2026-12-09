# Development status

_Last updated: 2026-12-09. Branch: `develop`._

## Phase status
| Phase | State |
|---|---|
| 0 Repository and DevOps baseline | Done (`a93d488`, `48bd0ca`) |
| 1 Frontend foundation | Done (`5d981d0`, `8f33d66`, `77eecce`, `227d0b7`) |
| 2 Frontend screens (mock data) | **In progress** |
| 3 Frontend verification (e2e, axe, cross-browser) | Not started |
| 4 Backend foundation (Express, Mongo, Flask) | Not started |
| 5 Integration (mock → http per module) | Not started |
| 6 QA, 7 Deployment and documents | Not started |

## Implemented routes (`apps/web`, mock data)
- **Public and Student:**
  - `/` home
  - `/explore` (search, category, sort)
  - `/courses/[courseId]` detail, free or paid
  - `/checkout/[courseId]` sandbox card payment
  - `/dashboard`
  - `/my-courses`
  - `/courses/[courseId]/learn/[lessonId]` player: mark complete, progress, auto-advance. The video itself is still a placeholder.
- **Auth:** `/login` (demo accounts, safe `next` redirect) and `/signup`.
- **Tutor:** `/studio` dashboard (KPIs, monetization progress, courses, submissions).
- **Checker:**
  - `/checker` dashboard with the review queue and a "Reviewed by you" history (J01, J02, J06).
  - `/checker/review/[submissionId]` content review (J03): a recommendation plus required comments. Only the assigned checker can review (M3-FE-3/4).
- **Admin:** `/admin` dashboard with approval tabs: awaiting forwarding, with checker, decision needed, published and returned.
  - Forward modal.
  - Decision modal: Publish appears only after a Checker Approve; Return to tutor needs a note; Reassign goes to a different checker (M3-FE-5, D3).
- **Tutor feedback:** the `/studio` submissions table shows the admin note and checker comments on returned content.
- **Not found:** a custom `not-found` page. An unknown dynamic ID returns status 200 with the not-found UI; this is how Cache Components behaves.

## Architecture snapshot
- **Service adapter:** `@/lib/api`, mock or http. Mock state lives in localStorage. Client hooks are in `@/lib/hooks`.
- **Session:** `SessionProvider` with demo users per role. `RequireRole` guards each area, for UX only.
- **Primitives:** see CLAUDE.md. Added `TextAreaField` and `RadioCards` (in `Field.js`). Shared shell: `AppShell`, with a drawer below 1024 px.
- **Fixtures:** `src/mocks/data/` holds `catalog`, `users` and `review`.

## Quality gates (last run)
- ESLint: 0 problems.
- Vitest: 38/38 passing (`tests/lib`, `mockApi` including the review workflow, `components`).
- `next build`: passes in Docker, 104 static pages.
- Browser check of checker review → admin return and publish (Playwright on `next start`): passes with 0 console errors.

## Remaining tasks (priority order)
1. ~~Content review workflow (M3-FE-3/4/5)~~: done.
2. **Tutor upload and course wizard (H02–H09, M3-FE-1/9/10).** New submissions enter the review flow.
3. **Watch page (C01–C04).** Video player, WebVTT subtitles, phrase selection, AskTutor panel (mock), language menu with right-to-left Urdu (M4, M6, M7).
4. **Remaining auth screens.** A02 verify email, A04–A07 forgot and reset password, A08 logout, A09/A10 tutor application.
5. **Profile and settings (G04–G09)** and **notifications (F04/F05, M9-FE-3/6).**
6. **Monetization (I01–I04) and Admin extras** (K05 users, K08 payments, K09 withdrawals, K12 policy settings).
7. **Phase 3:** Playwright e2e for every role, axe, 360 px responsive checks.
8. **Phase 4 onward:** backend.

## Open questions (supervisor)
- J04 review criteria are not approved. The SRS (p.69) lists only *proposed* criteria, so the review form records a recommendation and comments only, with no criteria checklist.
- D3, the final approval authority, is still unconfirmed (E-1). It is implemented as "Checker recommends, Admin decides".

## Immediate next task
Remaining task 2: the Tutor upload wizard (H02–H05) and course wizard (H06–H08).
- Fields come from SRS M3-FE-1/9/10.
- Mock submissions are stored in localStorage with status `Submitted`, so they appear in the Admin queue.
- No real file upload yet: storage is TBD-04, so record only the file metadata.
