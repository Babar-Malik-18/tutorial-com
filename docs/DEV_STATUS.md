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
  - `/courses/[courseId]/learn/[lessonId]` player: mark complete, progress, auto-advance. See "Watch experience" below.
- **Watch experience** (inside the lesson player; C01–C04, M4-FE-1, M6, M7):
  - Demo playback only: play/pause, seek, speed and time. There is no video file (TBD-04) and the UI says so.
  - Sample subtitles in English, Urdu (right-to-left), Hindi, Bengali and Simplified Chinese (D8), with an Off option. The language can be switched during playback and is remembered per user (M7-FE-2/5). Every lesson shows the same six sample sentences.
  - Transcript: jump to a time, "Ask" on a line, or select text to ask about a phrase.
  - AskTutor panel (mock, labelled): question up to 500 characters, phrase context, per-lesson chat history that persists, and Helpful/Not helpful rating (M6-FE-4/7/8). Replies are canned samples.
  - Existing progress: mark complete, auto-advance, previous/next and the progress bar are unchanged.
- **Auth:** `/login` (demo accounts, safe `next` redirect) and `/signup`.
- **Tutor:**
  - `/studio` dashboard (KPIs, monetization progress, courses, submissions with Edit/Delete for drafts).
  - `/studio/new` create menu (H01), then:
    - Video wizard: file, details, review and submit (H02–H05, H09).
    - Course wizard: details with level and USD price, curriculum sections and lessons, review and submit (H06–H08, H09).
  - Saved drafts resume at `/studio/new?draft=<id>`.
  - Only a complete, valid submission can be submitted. Status flow: `Draft → Submitted` (admin queue) → review workflow below.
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
- **Mock upload adapter:** `api.uploads.upload` records file name, size and type only (MP4 or WebM, ≤500 MB). Nothing is stored and nothing is playable; the UI says so (TBD-04). Created submissions live in localStorage (`mock-created`).
- **Fixtures:** `src/mocks/data/` holds `catalog`, `users` and `review`.

## Quality gates (last run)
- ESLint: 0 problems.
- Vitest: 49/49 passing (`tests/lib`, `mockApi` including review, tutor submissions, subtitles and AskTutor, `components`).
- `next build`: passes in Docker, 104 static pages.
- Browser checks (Playwright on `next start`), all with 0 console errors:
  - Checker review → admin return and publish.
  - Tutor video and course wizards, draft save and resume, validation errors.
  - Submission in the Admin queue → forward → Checker review → Admin publish.
  - Student watch flow: language switch and persistence, seek and playback, phrase to AskTutor, rating, chat persistence, lesson navigation and progress.

## Remaining tasks (priority order)
1. ~~Content review workflow (M3-FE-3/4/5)~~: done.
2. ~~Tutor upload and course wizards (H01–H09)~~: done. Not built: edit of Submitted or Published content (H11–H13, M3-FE-8; the re-review policy needs supervisor approval), delete confirmation page (H14), drag-and-drop ordering.
3. ~~Watch page (C01–C04)~~: done, on demo playback. Not built:
   - a standalone video watch page: the catalogue has courses only
   - real WebVTT, real AI replies and reply-language selection (M6-FE-9), which need the Phase 5 services
   - AskTutor recommended resources (M6-FE-5, E03) and the full chat history page (M6-FE-8, E01/E02)
   - like, comment, share, notes and playlists (M4-FE-2/3/5)
4. **Remaining auth screens.** A02 verify email, A04–A07 forgot and reset password, A08 logout, A09/A10 tutor application.
5. **Profile and settings (G04–G09)** and **notifications (F04/F05, M9-FE-3/6).**
6. **Monetization (I01–I04) and Admin extras** (K05 users, K08 payments, K09 withdrawals, K12 policy settings).
7. **Phase 3:** Playwright e2e for every role, axe, 360 px responsive checks.
8. **Phase 4 onward:** backend.

## Open questions (supervisor)
- J04 review criteria are not approved. The SRS (p.69) lists only *proposed* criteria, so the review form records a recommendation and comments only, with no criteria checklist.
- D3, the final approval authority, is still unconfirmed (E-1). It is implemented as "Checker recommends, Admin decides".

## Immediate next task
Remaining task 4: the remaining auth screens (A02 verify email, A04–A07 forgot and reset password, A08 logout confirmation, A09/A10 tutor application). Mock tokens and codes only.
