# Development status

_Last updated: 2026-12-12. Branch: `develop`._

## Phase status
| Phase | State |
|---|---|
| 0 Repository and DevOps baseline | Done (`a93d488`, `48bd0ca`) |
| 1 Frontend foundation | Done (`5d981d0`, `8f33d66`, `77eecce`, `227d0b7`) |
| 2 Frontend screens (mock data) | **In progress** |
| 3 Frontend verification (e2e, axe, cross-browser) | Done for Chromium (47 mock e2e + 5 real-API e2e); Firefox/WebKit and Lighthouse not run |
| 4 Backend foundation (Express, Mongo, Flask) | **In progress:** `backend/api` has M1 auth, M2 profile/settings/notifications/activity, M3 content and review, tutor applications (28 tests, API CI). Web `http` adapter wired for those modules. Flask not started |
| 5 Integration (mock → http per module) | Not started |
| 6 QA, 7 Deployment and documents | Not started |

## Implemented routes (`frontend`, mock data)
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
- **Auth** (A01–A09, SRS M1-FE-1/3/5/6):
  - `/login` (demo accounts, safe `next` redirect, "Forgot password?") and `/signup`.
  - Sign-up creates an unverified Student. Signing in before verifying sends the user to `/verify-email`.
  - `/verify-email`: 6-digit code, 15-minute expiry, single use, invalidated after 5 wrong tries, resend replaces the old code.
  - `/forgot-password`: gives the same reply for known and unknown emails.
  - `/reset-password?token=`: 30-minute single-use link, password rules, expired or used links rejected, "Password updated" state.
  - `/logout`: confirmation page. The session ends only after the logout call succeeds. The user menu now links to it.
  - Tokens and codes are stored only as SHA-256 hashes in the mock.
  - **Development mailbox:** no email service exists, so the code or link is shown on screen under a "no email was sent" notice (D12 is a later phase). Real delivery is not claimed.
  - The demo sign-in still checks no passwords, so a password reset consumes the token but stores no password.
- **Profile, settings and notifications** (G01, G04–G09, F04–F05; SRS M2-FE-1…7, M9-FE-3/6, M3-FE-7). Shared by all four roles; the sidebar follows the user's area.
  - `/profile`: avatar, name, headline, roles, bio, email, enrolled-course count and interests. Reached from the user menu.
  - `/settings/profile`: name (also shown in the header), headline, bio, and a profile picture (JPEG, PNG or WebP, up to 1 MB). Bad values are rejected and nothing changes.
  - `/settings/account`: email and verified status (read-only), roles, and a link to the email reset flow. No password change form, because the mock cannot check a current password.
  - `/settings/preferences`: preferred language (the same five as subtitles, or off), which also drives the player, and interested programming languages.
  - `/settings/privacy`: profile visible to others, and show my course count. The page previews what another user would see, using the saved settings. `profiles.getPublic` enforces them (tested). No public profile page exists yet, so nothing else uses it.
  - `/settings/notifications`: in-app on/off for three categories: content, account and course. No email channel.
  - `/settings/activity`: your own events only (sign-in and out, email verified, password reset, profile, picture, preferences, privacy, notification settings, Tutor application, enrolment).
  - Header bell (F04): unread count, latest five, mark all as read. `/notifications` (F05): All and Unread tabs, mark one or all as read, open the linked page.
  - Notifications are created by existing events and go only to the relevant user:
    - Tutor: submitted, forwarded to a checker, published, returned.
    - Checker: content assigned.
    - Admin: new submission, recommendation received, new Tutor application.
    - Applicant: application result.
    - Student: enrolment.
  - Choosing "off" for a category stops new notices in it.
  - Provisional, not defined by the SRS: the 1 MB picture limit, which categories and events exist, the activity events, and the fact that no category is mandatory (the SRS says mandatory notices "must be defined by policy").
- **Tutor application** (A09/A10, D4):
  - `/become-tutor`: form with bio, languages, qualifications and an optional https sample link; then a pending state, a rejection reason with reapply, or an approved state with a button to open Tutor Studio.
  - The user menu shows "Become a Tutor" to Student-only accounts.
  - Admin: a "Tutor applications" section on `/admin` (also in the sidebar) to approve or reject. Rejecting needs a reason.
  - Approval adds the Tutor role beside Student. The session picks it up without signing in again.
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
- Vitest: 100/100 passing (see also the list below) (`tests/lib`, `mockApi` including review, submissions, subtitles, AskTutor, verification, reset, Tutor applications, profile, settings, privacy, notifications and activity, `components`).
- `next build`: passes in Docker, 104 static pages.
- Browser checks (Playwright on `next start`), all with 0 console errors:
  - Checker review → admin return and publish.
  - Tutor video and course wizards, draft save and resume, validation errors.
  - Submission in the Admin queue → forward → Checker review → Admin publish.
  - Profile and settings: guest redirect, validation, picture, persistence, privacy preview, notifications for Admin and Student, preference suppression, activity, Admin shell on shared pages, name in the menu.
  - Auth: sign-up, unverified sign-in, code errors and verify, Tutor application with errors, Admin approve and reject-reason check, new Tutor opens Studio, logout confirm and stay, protected route after logout, forgot and reset (unknown email, mismatch, reused and bogus link).
  - Student watch flow: language switch and persistence, seek and playback, phrase to AskTutor, rating, chat persistence, lesson navigation and progress.

## Remaining tasks (priority order)
1. ~~Content review workflow (M3-FE-3/4/5)~~: done.
2. ~~Tutor upload and course wizards (H01–H09)~~: done. Edit of published content goes back to review (H11–H13, M3-FE-8, added 2026-12-12). Not built: delete confirmation page (H14), drag-and-drop ordering.
3. ~~Watch page (C01–C04)~~: done, on demo playback. Not built:
   - a standalone video watch page: the catalogue has courses only
   - real WebVTT, real AI replies and reply-language selection (M6-FE-9), which need the Phase 5 services
   - AskTutor recommended resources (M6-FE-5, E03) and the full chat history page (M6-FE-8, E01/E02)
   - like, comment, share, notes and playlists (M4-FE-2/3/5)
4. ~~Remaining auth screens and the Tutor application~~: done on the mock adapter. Real email delivery, password hashing, lockout after failed sign-ins (5 tries for 15 minutes in the design notes), session cookies and CSRF arrive with the backend (Phase 4/5).
5. ~~Profile, settings and notifications~~: done on the mock adapter. Not built: watch history (C10), playlists and liked videos (G02, G10), the public Tutor profile (G11), account deletion or deactivation (G12, open question), email notifications (needs the email service).
6. ~~Monetization and Admin extras~~: the five ready items are done as labelled mock features (see "M10 build" below). Not built: K12 settings screen, Admin user actions, payment provider, real payouts.
7. **Phase 3 (in progress):** first Playwright pass done (see "Phase 3 verification"). Still to do: e2e for the auth, Tutor wizard, review and watch workflows (their earlier checks were manual), axe and 360 px on the remaining routes, cross-browser, Playwright in GitHub Actions.
8. **Phase 4 onward:** backend.

## Open questions (supervisor)
- Provisional security decision, not an SRS requirement: an unverified account cannot sign in until its email is verified. Needs supervisor confirmation.
- Provisional account choices (listed under Profile, settings and notifications): picture limit, notification categories and events, activity events, no mandatory notices.
- The Tutor application criteria were set by the owner (2026-12-12), not the supervisor. Record them in SRS v1.1 if approved.
- J04 review criteria are not approved. The SRS (p.69) lists only *proposed* criteria, so the review form records a recommendation and comments only, with no criteria checklist.
- D3, the final approval authority, is still unconfirmed (E-1). It is implemented as "Checker recommends, Admin decides".

## M10 build: five ready items (mock features)
Done on the mock adapter, each screen labelled "Demo feature with provisional figures". No real payment or transfer.
- **Tutor** `/studio/earnings` (I01/I02, M10-FE-5/6/7): eligibility bar, totals, payment history for own courses only, "Unavailable" (not zero) if inputs are missing. `/studio/withdrawals` (I03/I04, M10-FE-8): request form (amount, free-text payout reference), unique reference, Pending status, own requests only.
- **Admin** `/admin/withdrawals` (K09, M10-FE-9): queue, Approve or Reject, reason required to reject, "Approved" never claims funds were sent. `/admin/payments` (K08) and `/admin/users` (K05/K06): read-only.
- **Provisional figures** (70/30, $50, 5,000 views) live only in `src/lib/monetization.js`. The Tutor dashboard bar now says "Provisional".
- **Access:** adapter reads and writes check the role (`FORBIDDEN` or an empty list), and the routes sit behind `RequireRole`. The real API must enforce the same (Phase 5).
- **Sample data:** `src/mocks/data/finance.js` (rows flagged `sample`). Withdrawals are stored in localStorage `tutorial-com:mock-withdrawals`.
- **Not built, by design:** a "Paid" status (when a withdrawal counts as paid is undecided), refunds, Admin user actions, K12.
- **Verified:** lint clean, 82 tests pass (new: `finance.test.js`, `financeUi.test.jsx`), build passes in Docker. No browser run: local Next is blocked by Smart App Control; Phase 3 Playwright should cover these routes.

## M10 monetization and Admin extras: requirements check (read-only, no code changed)
The SRS opens Module 10 with: provider, view threshold, revenue-sharing formula, fees, currencies, refund policy and withdrawal rules "have not been finalized" and "must be approved before implementation and acceptance testing". TBD-01 (threshold, eligible view, period, fraud handling, formula) and TBD-03 (provider, methods, refunds) are still open. The mockups (I02, K05, K09) are visual references only and contain figures the SRS does not define.

| Area | Approved requirements and screens | Defined by the SRS | Unspecified or needs a decision | Existing code |
|---|---|---|---|---|
| Tutor earnings and history | M10-FE-3, 4, 5, 6, 7; I01, I02, I04 | Earnings are calculated from confirmed, eligible transactions only. A tutor sees only their own records. Missing data is shown as unavailable, never as a confirmed zero. A failed calculation is flagged and does not overwrite verified earnings. | The revenue-sharing formula, the eligible-view definition, the threshold, the period, anti-abuse rules, and whether earnings come from sales, views or both (M10-FE-6 says "sales, view, engagement"). | Student sandbox payments are recorded (M10-FE-1/2, partly). The Tutor dashboard shows an eligibility bar. Its 5,000 is a hardcoded constant from fixture view counts. No earnings records exist. |
| Tutor withdrawals | M10-FE-8; UC-11; I03, I04 | An eligible tutor can request a withdrawal. The request gets a unique reference and a Pending status. Requests that break the balance or account rules are rejected. A failed save shows no false confirmation. | The minimum balance, the withdrawal policy, what "account requirements" are (payout account fields), who is eligible, and whether any hold or clearing period exists. | None. |
| Admin user management | M1-FE-4 and the Admin role (Table 2.1, "manage users"); K05, K06, K07 | An Admin manages users. Role-based access applies. Tutor applications are reviewed (built as D4). | Which user actions exist (suspend, remove, deactivate), their effects and reasons, and whether manual registration or CSV export are in scope. Account deletion is still an open question (G12). | Tutor applications (approve or reject with a reason) in `/admin`. No users list. |
| Admin payment management | M10-FE-2, M10-FE-10; K08 | Transactions and their reported statuses are recorded. Duplicate or unverifiable confirmations create no extra purchase. Failures and timeouts give a pending or failed status "according to the approved transaction-handling policy". | The provider (TBD-03), the transaction-handling policy, refunds and cancellations, and what an Admin may do with a payment. | Mock payment records per student (status, last 4 digits only). No Admin view. |
| Admin withdrawal management | M10-FE-9; UC-11; K09 | An Admin approves or rejects a request and records the decision. Reject reasons are recorded "where required". Unauthorized users cannot decide. A failed update keeps the last confirmed state. "Approval does not itself prove that funds were transferred." | The withdrawal policy, the payout method, and when a request counts as paid. | None. |
| Admin monetization and policy settings | Table 2.1 ("administer monetization and withdrawal requests"); K12 | Nothing detailed. No M10 requirement defines a settings screen or its fields. | Everything: which settings exist, their values and any approval rules. | None. |

**Mockup content the SRS does not support** (do not build without approval): the 14-day escrow, the "70% Tutor Share" label, the $50 minimum, auto-clearing and scheduled payouts, goal pacing, the statement PDF, bank-account and "Direct Wire" details, JazzCash and Easypaisa methods, batch processing, SLA and priority tiers, held or flagged requests, manual registration, CSV exports and a "Super Admin" role. Several were already excluded by decisions D5 and D6.

**Implementation-ready now (no business figures needed):**
1. Admin withdrawal queue and decision flow (M10-FE-9): list, Approve or Reject, a reason recorded for rejections, a status that never claims funds were sent, an unauthorized-role check, and a failed update that keeps the last state. It works on mock withdrawal requests whose amounts are sample data.
2. Tutor withdrawal request form and status list (M10-FE-8, I03/I04): unique reference and Pending status, validation, and no false confirmation. The minimum balance, and any payout-account fields beyond a free-text reference, must come from a settings value that is explicitly marked "pending approval".
3. Tutor earnings and payment history view (M10-FE-7): the layout, the rule that only the tutor's own records show, and an "unavailable" state instead of a zero. Amounts come from mock transactions through a formula held in one clearly labelled provisional setting.
4. Admin payments list (K08, M10-FE-2): a read-only list of recorded transactions with their status.
5. Admin users list (K05/K06): a read-only list with roles and verified status, plus the existing Tutor applications. No suspend or remove until the actions are defined.

**Genuine supervisor blockers** (needed before acceptance, not before a clearly labelled mock):
1. The revenue-sharing formula, or whether tutors earn from sales only (M10-FE-3/6). The 70/30 split is only a working assumption (D18).
2. The monetization threshold and the eligible-view definition, period and anti-abuse rules (TBD-01). The 5,000 figure must not be called final; the Tutor dashboard bar should say "provisional".
3. The withdrawal policy: the minimum balance, payout account requirements, eligibility and when a withdrawal counts as paid (M10-FE-8/9).
4. The payment provider, refunds, cancellations and the transaction-handling policy (TBD-03). Currency is USD under D5.
5. Which Admin user actions exist (suspend, remove, deactivate) and their effects (K05–K07, G12).
6. Whether a monetization settings screen (K12) is wanted, and which fields it has.


## Phase 3 verification (first pass)
- **Browser testing works in Docker.** Image `tcom-pw` (node:24-bookworm-slim plus Chromium and its system libraries) with the `tcom-web-work` volume. Config `frontend/playwright.config.mjs`, specs in `frontend/e2e/`, run with `npm run build && npm run test:e2e`. Nothing on Windows security was changed.
- **16 e2e tests pass (3 stable runs):** M10 access control for guest, Student, Tutor and Admin; Tutor earnings (own payments only, provisional labels); withdrawal validation and persistence across reload; Admin reject-needs-reason and approve-records-only; read-only payments and users; a cross-role Tutor request, Admin decision, Tutor sees the outcome; key routes of all four roles load with no console errors; Checker blocked from /admin and sign-out ends the session; axe (WCAG A/AA, serious and critical) and no horizontal overflow at 360 px on the finance routes, Tutor and Admin dashboards and main Student pages.
- **Real defects found and fixed:** (1) every data table made the page scroll sideways on phones, because visually hidden header text escaped the table scroll box (`DataTable` wrapper is now `relative`); (2) the scrollable table region was not keyboard-focusable (axe `scrollable-region-focusable`; now a labelled, focusable region); (3) the header gap is tighter on small screens.
- **Second pass (33 e2e tests in total, all passing):** auth (sign-up validation, unverified sign-in blocked, wrong and right code, duplicate email, generic login error, forgot and reset with single-use link, neutral response for unknown email); Tutor video and course wizards (per-step validation, bad file type, draft save and resume, submit); review workflow with approve, reject-then-return (publish hidden after a Checker reject, note required) and reassign, plus a Checker blocked from another Checker's submission; Student watch (enrol, play, seek, speed, subtitle switch and persistence, AskTutor empty and normal ask and rating, lesson completion and progress after reload, paid course locked, declined then successful sandbox card); axe and 360 px on 35 routes across guest, Student, Tutor, Checker and Admin.
- **More defects found and fixed:** the role badge showed on phones and pushed the Checker header 25 px wide (`hidden` lost to `inline-flex`); the settings layout overflowed by 95 px on phones (grid column and picture row); three colour-contrast failures (active transcript time, active and locked syllabus items).
- **CI:** the `Web CI` workflow now installs Chromium and runs `npm run test:e2e` after the build. Not yet seen running on GitHub; check the first run.
- **Also green:** ESLint, 82 unit and component tests, production build.
- **Observation:** sign-out redirects straight to /login, so the "signed out" panel shows only on a repeat visit.
- **Not covered yet:** other browsers (Firefox, WebKit), Lighthouse, and the items under Remaining tasks.

## Fast-track pass (Step 2)
- **M3 content manager:** Tutor Content page (revise a Returned item, remove own Draft/Rejected/Published); Admin All Content (remove needs a reason of 10+ characters). "Rejected" shows as "Returned"; "Removed" added. Re-review policy for editing Submitted or Published content still needs the supervisor.
- **M4/M6/M8 engagement (mock):** watch history (`/history`), like, share, comments, notes download, playlists with a default "Watch later" (`/playlists`), AskTutor chat list (`/asktutor`), reply language (5 languages, unsupported gives UNSUPPORTED_LANGUAGE), recommended resources, "Recently viewed" on the dashboard. API: `api.engage.*`.
- **E2E now 37 tests (all pass):** adds engagement and the full a11y/360 px sweep (about 40 routes).
- **Backend `backend/api` (Express 5, Mongoose 9, zod 4, jose):** config validation, helmet, CORS, rate limit, response envelope, central error handler. M1 auth: register, verify email (6-digit code, 5 tries, resend), login (generic error, 5 failures lock for 15 minutes), refresh rotation with reuse detection (revokes all sessions), logout (needs CSRF), `/me`, forgot/reset password (single-use, other sessions revoked), RBAC (`GET /admin/users`). Passwords use scrypt from `node:crypto` (no native dependency; the plan named Argon2id, swap later if wanted). Mailer is a dev outbox: **nothing is sent**. 10 tests with supertest and mongodb-memory-server; ESLint clean. CI: `.github/workflows/api-ci.yml`.
- **Defect fixed in the API:** jose cannot clone a Mongoose array, so the JWT roles claim is copied to a plain array.
- **Run API checks in Docker** (image `tcom-api`, volumes `tcom-api-work`, `tcom-mongo-bin`): copy `backend/api` to /app, `npm ci`, `npm run lint`, `npm test`.
- **Not yet in the API:** M2 profile, M3 content and review, M4/M5, M6 (AI provider unconfigured), M7 (Flask), M8, M9, M10 (provider and policy unapproved). The web `http` adapter is still mostly `notYet` stubs, so the web runs on the mock adapter.

## Backend M2/M3 and web wiring (fast-track, latest)
- **API (`backend/api`, 28 tests, lint clean):** M2 `GET/PUT /profile`, `PUT/DELETE /profile/picture` (JPEG/PNG/WebP, 1 MB, stored as a data URL because file storage is unconfigured), `GET /profiles/:id` (private profiles hidden from others), `GET/PUT /settings/:section`, `GET /activity`, notifications list/read. M3 `/content` CRUD with ownership, `/reviews/:id/assign|recommendation|decision` and `/reviews/checkers`, Draft to Published workflow with D3 (Publish only after a Checker Approve), conditional updates against double decisions. Tutor applications (`/tutor-applications`, Admin approves and the Tutor role is added). Edits to Submitted/Published content stay refused (re-review policy unapproved). Seed: `npm run seed` (demo accounts, refuses production).
- **Security review findings fixed:** atomic login failure and verification-attempt counters, conditional code consumption, atomic refresh rotation with reuse revocation, 5 verification emails per hour per account. Account lockout stays (approved design); mitigated by the 15-minute lock and the per-IP limiter.
- **Web `http` adapter** (`NEXT_PUBLIC_API_MODE=http`, `NEXT_PUBLIC_API_BASE_URL`): `{...mockApi, ...wired}`. Wired: auth, profile, settings, notifications, activity, content and review, tutor applications. Still mock in http mode: catalogue (M8), learning (M5), payments and withdrawals (M10), engagement (M4), subtitles (M7), AskTutor (M6), uploads (storage unconfigured). `lib/api/http/remote.js` mirrors server data into localStorage keys (`tutorial-com:http:*`) so the synchronous hooks keep working; `SessionProvider` hydrates every 30 s and signs out a dead session. Requests send cookies and the CSRF header and renew an expired access token once.
- **Defect fixed:** Admin dashboard crashed when the Checker list had not loaded yet.
- **Tests:** 5 Playwright tests against the real API (`frontend/e2e-http`, `playwright.http.config.mjs`, `npm run test:e2e:api`; API on in-memory MongoDB with demo accounts) plus 6 adapter unit tests. Mock e2e still 37/37. CI (`web-ci.yml`) runs the real-API run after the mock run; not yet seen on GitHub.
- **Docker run for the real-API e2e:** web container with the API volume mounted at /api, `MONGOMS_DOWNLOAD_DIR=/mongo-bin`, `apt-get install libcurl4`, `NEXT_PUBLIC_API_MODE=http npm run build`, then `npx playwright test -c playwright.http.config.mjs`. Rebuild in mock mode afterwards.
- **Stray files:** `D:uild.log` and `D:un-in-linux.sh` could not be deleted by the assistant (sandbox refusal); delete them by hand.

## Frontend completion pass (latest)
- **New since the M3 wiring:** `/liked` (C12 liked videos), `/admin/settings` (K12, editable provisional monetization policy, mock), `/checker/criteria` (J04, read-only; criteria unapproved), `/videos/[videoId]` (standalone published video, guests prompted to sign in), user detail modal (K06), subtitles and notes on the video wizard (M7-FE-4, M4-FE-5; stored by the API too), mobile search icon in the shell, Explore Videos section, AskTutor link on Home. A links crawler (`e2e/links.spec.js`) proves no internal link is dead for guest, Student, Tutor, Checker and Admin.
- **Last validation (all executed, Docker):**
  - web ESLint: clean
  - Vitest: 100/100
  - production build (mock mode): 133 pages
  - mock-mode Playwright: 47/47 (smoke, auth, engagement, watch, wizards and review, M10, admin settings, links, axe + 360 px overflow)
  - real-API Playwright (http-mode build): 5/5
  - API lint clean, API tests 28/28
- **Mock vs real:** there is no global banner any more; features without a real service carry a small "In development" notice (`components/ui/InDevelopment.js`, registry in `lib/features.js`) or their existing feature-specific notice. In http mode only auth, profile, settings, notifications, activity, content/review and Tutor applications are real; catalogue, learning, payments, withdrawals, engagement, subtitles, AskTutor and uploads stay labelled mock, so in http mode the catalogue shows only the signed-in user's own content (M8 deferred).

## Final verification (develop at 6660217, 2026-12-09)
All executed; nothing below is assumed.
- Web ESLint clean; Vitest 100/100; production build OK (134 pages, mock mode; 127 in http mode).
- Mock-mode Playwright 47/47 (includes Liked videos, link crawler per role, axe and 360 px overflow for guest, Student, Tutor, Checker and Admin).
- Real-API Playwright 5/5 (http-mode build, in-memory MongoDB, seeded demo accounts).
- API ESLint clean; API tests 28/28.
- GitHub Actions on 6660217 (pushed after the run): Web CI, API CI and Repository hygiene all succeeded.
- Git: working tree clean; `origin/develop` = `develop`.
- **Branch and PR state (observed, not changed):** PR #1 (develop to main) shows MERGED at 2026-12-09 04:49 UTC by the repository owner's account, and `origin/main` is 5e5b3fc ("Develop (#1)"), which holds the early develop work only. No assistant action merged it. Everything after 44c260a (M2/M3, http adapter, frontend completion) is on `develop` only and not on `main`. Local `main` is still the baseline a93d488 and was not touched.
- **Limitations:** Firefox, WebKit and Lighthouse not run; accessibility is axe (serious/critical) on Chromium only, no manual screen-reader pass; tablet width is covered by the shell's responsive layout but only 360 px is asserted by test; http mode shows only the user's own content until M8 exists. Deferred and blocked items are listed under "Unfinished or blocked".

## Real platform completion: Phase 0 (foundation), done
Roadmap: the "Real platform completion audit" (phases 0 to 9). Phase 0 delivered, all executed in Docker:
- **Email:** `lib/mailer.js` sends through nodemailer when `SMTP_HOST` (+ `MAIL_FROM`) is set, otherwise the in-memory dev mailer. Delivery failures never change a response (no account enumeration). The dev mailbox endpoint `GET /api/v1/dev/mailbox?email=` is opt-in (`DEV_MAILBOX=true`), exists only without SMTP, only when NODE_ENV is development or test, and answers only requests from the same machine (anyone who could read it could take over accounts); config refuses it in production, and the server refuses to start in production without SMTP. A same-host reverse proxy would make every request look local, so never enable it on a reachable server; the web DevMailbox polls it, so a real new user can verify and reset in development. Mailpit instructions are in `backend/api/.env.example`. **No SMTP provider is configured; real delivery is untested against a live provider.**
- **Defect fixed:** after email verification the web signed the user in locally although the API starts no session, so the session was dropped. The real API now sends the user to sign in once (`/login?verified=1`); mock mode is unchanged (`signsInOnVerify`).
- **Admin bootstrap:** `npm run create-account` (env ACCOUNT_ROLE=admin|checker, ACCOUNT_NAME, ACCOUNT_EMAIL, ACCOUNT_PASSWORD) works in production, never overwrites an account, password never printed.
- **Pagination:** `?page=&limit=` and `meta {page, limit, total, pages}` on users, content, notifications, activity and applications; default limits unchanged.
- **OpenAPI:** `docs/api/openapi.yaml` (existing endpoints only); a test checks every documented path and method is a real route.
- **Banner removed;** logo enlarged (header 4.5 rem, logo 40 px on phones up to 64 px on desktop, larger on the auth screens).
- **Not done in Phase 0:** a shared server-state layer replacing the localStorage mirror (the mirror is kept; each later phase adds its own hydrate slice); a real SMTP provider.
- **Results:** web lint clean, Vitest 100/100, build OK (134 pages), mock Playwright 47/47, real-API Playwright 6/6 (new: register, read the dev mailbox, verify, sign in, reset password), API lint clean, API tests 35/35 (new: mailer, failing mail service, dev mailbox gating, bootstrap, pagination, OpenAPI). Not run again: Firefox, WebKit, Lighthouse.

## Real platform completion: Phase 1 (real catalogue and search, M8 core)
- **API** (`routes/catalog.js`, public, rate-limited, no sign-in): `GET /api/v1/catalog/categories`, `/catalog/courses` (q, category, level, price, sort, page, limit), `/catalog/courses/:id`, `/catalog/videos`, `/catalog/tutors/:tutorId`. Only **Published** content is returned; private fields are never leaked; tutors with a private profile are hidden. Content gains `tutorName`, `views`, `enrolledCount`, `publishedAt`.
- **Where the data comes from:** the catalogue is empty until content goes through the real workflow (Tutor submits, Admin forwards, Checker recommends, Admin publishes). No demo data is seeded in Atlas. Views and enrolments stay 0 until M4/M5 are server-side (Phase 2).
- **Ranking:** relevance = in-memory term matching; trending is **provisional** (views + 3 x enrolled; the BR-14 weights are not approved). Filters run in MongoDB, then terms, rank and pagination in memory, capped at 2000 candidates; fine for an FYP catalogue, revisit with a text index if it grows.
- **Web:** `httpCatalog` (in-memory store with `useSyncExternalStore`; hooks `useCatalog`, `useCourse`, `useCatalogSearch`); Home, Explore, course detail, lesson and checkout routes, video page now read it in http mode. The "catalogue is sample data" notice no longer shows in http mode (the catalogue is real). Mock mode is unchanged.
- **Still mock/browser-local in http mode:** enrolment and progress (M5), engagement (M4), payments and withdrawals (M10), subtitles (M7), AskTutor (M6). Video playback is not real until Phase 3 (storage provider).
- **Local setup:** API `backend/api/.env` (gitignored) points at MongoDB Atlas using the **standard (non-SRV) connection string**, because some routers refuse Node's SRV DNS lookups (`querySrv ECONNREFUSED`). Web `frontend/.env.local`: `NEXT_PUBLIC_API_MODE=http`, `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1`. The web dev server runs in Docker (Smart App Control blocks native Next binaries).

## Real platform completion: Phase 2 (learning, engagement, account), done
- **API:** `routes/learning.js`. M5: `GET /learning`, `POST /learning/enroll` (free published courses only; paid answers 402 until a payment is confirmed), `PUT /learning/:courseId/lessons/:lessonId`, `PUT /learning/:courseId/last-lesson`. M4: `GET /engage/state`, history (`POST/DELETE /engage/history`), likes, comments, playlists. Every route acts on the signed-in user only; titles come from the published content, never from the client. Enrolling raises `enrolledCount` once (unique user+course index), notifies the student and the Tutor and records activity. A view is counted once per user and lesson per 24 h and never for the Tutor's own views (provisional rule; the monetization view threshold, BR-15/D18, is still unapproved). Lessons of a course need enrolment or a free preview; standalone videos are open to any signed-in user.
- **Account (M2-FE-4):** `POST /auth/change-password` (current password required; counts toward the lockout; signs out other sessions; records activity) and a Change password form on the Account page (real API only; the demo mode checks no passwords).
- **Web:** `lib/api/http/learning.js` and `engage.js` mirror the server into the local cache; `hydrate()` loads them at sign-in. `useEnrolledCourses` fetches each enrolled course's detail (progress and resume need the curriculum). `useCourse` no longer returns a curriculum-less summary in http mode (a direct load used to crash the enrol panel). The "Enrolment and progress are saved in this browser" notice is gone in http mode. Checkout in http mode says card payments are not enabled (no provider configured) instead of simulating a charge.
- **Admin and money in real mode:** the Admin's user list is the real accounts (`GET /admin/users`, mirrored at sign-in). Payments, earnings and withdrawals are honestly empty with a "payments are not connected yet" notice, and the demo mode's sample rows never appear (no payment provider is configured). The monetization policy (K12) is now a server setting: `GET/PUT/DELETE /policy/monetization` (everyone reads, only an Admin writes; provisional values, TBD-01/TBD-03). The "analytics" notice is off in real mode because the Tutor figures come from real counters.
- **Fixes found by the new browser tests:** the curriculum accordion captured "first section open" before the detail arrived (stayed collapsed with a wrong "Collapse all"); the course page crashed on a direct load for an enrolled user.
- **Results:** API lint clean, 58/58 tests (learning, engagement, change-password, policy added); web lint clean, Vitest 117/117; real-API Playwright 16/16 (new: catalogue, learning loop verified from a brand-new browser, change password, policy and users); mock Playwright 47/47. Not run: Firefox, WebKit, Lighthouse.
- **Still not real:** payments, earnings and withdrawals (M10), subtitles (M7), AskTutor (M6), video upload and playback (storage), notes upload, Tutor analytics figures.

## Real platform completion: Phase 3 and 4 (video storage, playback, subtitles), done on local storage
- **Storage:** files are kept on the API server's disk (`UPLOAD_DIR`, default `backend/api/uploads`, gitignored), behind a small interface in `lib/storage.js` so a hosted provider (Cloudinary, S3) can replace it without touching the routes. No paid service is used. Limits (D11 working assumptions): MP4 or WebM, 500 MB (`UPLOAD_MAX_BYTES`), 60 minutes (`VIDEO_MAX_SECONDS`). Heads-up: local disk is not durable on free hosting; moving to hosting needs a provider adapter or a persistent disk.
- **API** (`routes/media.js`): `PUT /uploads/video` and `PUT /uploads/subtitle?language=` (Tutor, CSRF; the body is the raw file; the format is checked from the real bytes, so a renamed file is refused; rejected files are deleted), `GET /media/:uploadId` (signed in; HTTP range so seeking works; owner, Admin, assigned Checker, or published content with the same enrolment and free-preview rule as the lesson). Content now keeps only the Tutor's **own** uploads (`file.uploadId`, lesson `file`, subtitle `tracks`); what is stored is read from the upload record, never from the client. Submitting a Video or a Course needs a real uploaded video (every lesson). Automatic subtitles answer 400: no language service is configured. The public catalogue exposes `videoId` and `subtitleTracks` (language and file id), not storage details.
- **Web:** the wizard uploads the video with a progress bar, per-lesson videos for courses, and one WebVTT file per language (five languages, D8). The watch pages use a real `<video>` with the Tutor's subtitles as native text tracks, a language menu, a transcript built from the uploaded file and click-to-seek. Without a video or subtitles the page says so. Mock mode keeps the labelled demo player. Study-notes upload is not available in real mode (notes are not stored).
- **Security review fixes (two committed bugs):** lesson ids are issued by the server (a client could reuse another course's lesson id and share its likes, comments and views); the counted-view window now lives in its own collection with an atomic claim, so clearing watch history or two simultaneous requests cannot count a second view.
- **Duration** is measured in the Tutor's browser when the file is chosen and sent with the upload (no server-side video processing); an unreadable length is stored as 0.
- **Results:** API lint clean, 71/71 (new: uploads, limits, magic bytes, range, access, ownership, subtitles, id issuing, view window); web lint clean, Vitest 122/122; real-API Playwright 18/18 (new: wizard upload with subtitles, a published video plays with the uploaded frames and subtitles switch; a course lesson plays after enrolment and a stranger gets 401); mock Playwright 47/47. Not run: Firefox, WebKit, Lighthouse, a real 500 MB upload.
- **Not done:** subtitle upload per course lesson in the wizard (the API supports it), study-notes storage, video thumbnails and processing, a hosted storage provider.

## Real platform completion: Phase 5 (AskTutor, M6), done
- **API** (`routes/asktutor.js`, `lib/ai.js`): `GET /asktutor/status`, `GET /asktutor/history`, `POST /asktutor/messages`, `PUT /asktutor/messages/:id/rating`. Context = lesson title, course, description and the uploaded subtitles within ±30 s of the playback time (M6-FE-3); the selected phrase (M6-FE-4); reply language en/ur/hi/bn/zh (M6-FE-9, D8); the last 6 turns as memory. Same access rule as watching. Per-user limit `ASKTUTOR_PER_MINUTE` (refused requests do not count). A refusal, timeout or provider error returns the ERR-02 limitation message and stores nothing. No names, emails or ids are sent to the AI (NFR-16).
- **Provider:** Google **Gemini** (the team's choice; REST `generateContent`, model `GEMINI_MODEL`, default `gemini-2.5-flash`) when `GEMINI_API_KEY` is set in `backend/api/.env`; Claude as an alternative when `ANTHROPIC_API_KEY` is set; with neither, AskTutor says it is not set up and the Ask button is disabled. D9 recorded Claude; the supervisor packet (E-8) should be updated to Gemini.
- **Web:** `lib/api/http/asktutor.js`; the panel loads the server conversation, sends the current video time, rates answers on the server, and labels answers as AI-written.
- **Results:** API 77/77 (fake AI client; the real provider is never called in tests), web Vitest 122/122, real-API Playwright 18/18, mock Playwright 47/47. A live Gemini call was not run in tests.

## Real platform completion: Phase 6 (M9 Tutor analytics, AskTutor hardening), done
- **Tutor analytics (M9-FE-2, M9-FE-5):** `GET /api/v1/analytics/tutor` (Tutor only, own published content only) counts from stored records: views (once per student and lesson per 24 h), enrolments, completions, average progress (completed / lessons x 100, averaged over enrolments; null with no enrolments), likes, comments and AskTutor questions. Watch time and revenue are not recorded, so they are not reported. The Tutor dashboard shows these per item; while loading or on failure it shows "…" or "Unavailable" with a retry, never zeros. The demo mode reports only the sample catalogue's views and enrolments and marks the rest "Not recorded".
- **AskTutor hardening (security review):** the per-minute and new daily limit (`ASKTUTOR_PER_DAY`, default 100) run after validation and the access check, directly before the AI call, and every AI call counts, including failed ones; VTT tag stripping is linear and cue text capped; AI failure logs carry only status, error kind and provider code.
- **Student, Checker and Admin dashboards (M9-FE-1, M9-FE-4):** already read real data in real-API mode (enrolments and progress, review queue, submissions).
- **Results:** API 80/80, web Vitest 124/124, real-API Playwright 18/18, mock Playwright 47/47.

## Real platform completion: Phase 7 (M7 subtitle translation, live Gemini), done
- **Live AI check:** with the user's GEMINI_API_KEY in backend/api/.env, a real AskTutor question (about 3.8 s) and a real JSON subtitle translation into Urdu (about 1 s, code terms kept) succeeded through the adapter. Automated tests use a fake AI client.
- **Subtitle translation (M7-FE-3):** `POST /api/v1/uploads/subtitle/:uploadId/translate` { language } (Tutor, own subtitle uploads only). Cue timings are kept; text goes to the AI in batches of 40 as a JSON array and is checked line for line; an incomplete answer saves nothing (502). The result is a new subtitle Upload with `translatedFrom` and `sourceUploadId`, attached like any track, so it goes through Checker and Admin review. The wizard offers "Translate from English" per missing language; translated tracks show an "AI translated" badge, and the player labels them "(AI translated)".
- **Spend limits (security review):** a repeat request for the same track and language reuses the earlier translation; `TRANSLATE_PER_DAY` requests (default 20) and `TRANSLATE_CUES_PER_DAY` subtitle lines (default 3000) per Tutor, the line budget charged before the AI call (TranslationRun records) so failed attempts count; one translation per Tutor at a time; 5-minute deadline; the loop stops if the Tutor disconnects. VTT timing lines use an anchored, bounded pattern and are skipped above 200 characters.
- **Open question:** D10/CON-4 place translation in the Flask language service; until it exists, translation runs in the Express API behind the same AI adapter. M7-FE-4 (speech-to-text) is not built.
- **Results:** API 84/84, web Vitest 124/124, real-API Playwright 18/18, mock Playwright 47/47.

## Real platform completion: Phase 8 (account, sign-out and real-world polish), done
- **Sign-out fix:** the confirm page now ends with a full page load to `/login?signedOut=1` (a client transition could hang on a slow first compile, and the old router cache kept the previous user's pages); the sign-in page confirms it. Root cause of the reported "stuck" sign-out was the Next dev server compiling on first visit; the local web container now runs a production build (`next build && next start`, rebuilt on `docker restart tcom-web`).
- **Sessions (M1-FE-5):** users carry a `sessionVersion` that is put in the access token and checked on every request. `POST /auth/logout-all` ("Sign out of all other devices") and a password change raise it, so other devices are signed out at once rather than when their 15-minute token expires.
- **Account deletion (G12, M2-FE-4):** `DELETE /api/v1/account` { password } deletes the account and its personal data (sessions, tokens, enrolments with counter correction, history, likes, comments, playlists, AskTutor chats, notifications, activity, drafts, uploads and their files). Staff accounts (403) and Tutors with published or in-review content (409) are refused with the reason. Settings → Account has the danger-zone form. G12 was listed for a supervisor ruling; built at the user's request for real-world use.
- **AskTutor chats page (M6-FE-8):** `GET /asktutor/conversations` lists the student's own conversations (newest first, latest 4 messages, lesson and course titles); the page no longer shows the demo "mock assistant" banner in real mode.
- **Polish:** profile picture control styled (upload/change/remove), stale "mock storage" text shown only in demo mode; visitors see only public navigation plus a sign-in card; site footer with Terms of use and Privacy pages (factual: what is stored, cookies, Gemini, choices), linked from the sign-up consent checkbox.
- **Security review fixes:** sessions record why they ended (rotated, signed out, reuse); refresh-token reuse detection fires only for genuinely rotated tokens, and a session older than the user's `sessionVersion` cannot be refreshed. Password reset now also ends existing access tokens. Account deletion has a per-user rate limit and an atomic attempt reservation (parallel guesses cannot pass the 5-attempt lockout), and lowers each course's enrolment counter only for enrolments it actually deleted.
- **Results:** API 91/91 (lint clean), web Vitest 124/124, real-API Playwright 18/18, mock Playwright 47/47.

## Real platform completion: Phase 9 (smart video player and page sizing), done
- **Smart player (M4-FE-1, M7-FE-1/5, M6-FE-4, C01–C04):** custom controls over the streamed video: play, ±10 s, volume, seek bar with buffered range and hover time, speed 0.5–2x, picture-in-picture, theatre mode, full screen, auto-hiding controls, loading spinner, "Watch again", and resume from the last position. Keyboard: K/Space, J/L, arrows, M, F, C, T. Subtitles are drawn over the video (so they work in full screen) in a chosen size, with an optional second language underneath; clicking words picks a phrase for AskTutor (C02), and each line has an "ask about this line" button. Settings (size, second language, theatre, volume, speed) are kept on the device.
- **Study panel:** beside the player on large screens (below it on small ones), tabs for Lessons (course player), a searchable Transcript that follows the video, and AskTutor as a chat (Enter sends, newest message in view).
- **Page sizing:** the browser no longer needs zooming out. Laptop widths (1024–1535px) get about 8% tighter spacing and headings; the header is 64px with a smaller logo; pages use three widths (wide lists and dashboards, medium forms and profile, narrow reading pages); the footer stays at the bottom of short pages.
- **Results:** web lint clean, Vitest 124/124, mock Playwright 47/47, real-API Playwright 18/18.

## Real platform completion: Phase 10 (email change, real email, automatic subtitles), done
- **Real email (D12):** Brevo SMTP is enabled in the local backend/api/.env (login verified with nodemailer); sign-up codes, reset links and account notices go to real inboxes, in branded HTML with a plain-text part. The development mailbox turns itself off when SMTP is on.
- **Change email (M2-FE-4):** Settings → Account. Password check (shared atomic lockout), 6-digit code to the new address (atomic hourly quota, per-user guess limit), then the email switches, every other device is signed out, reset links end and the old address gets a single-use 7-day undo link (/revert-email). Undo restores the address, replaces the password with an unknown one, ends every session and mails a reset link; the old address stays reserved while its link is valid, and a later intruder link cannot cancel the owner's older one.
- **Automatic subtitles (M7-FE-4, CON-4, D10):** new Flask service backend/language (Flask 3.1, gunicorn, faster-whisper base model on CPU, own PyAV decoder because PyAV 15+ broke faster-whisper's). The API streams the Tutor's video to it with a shared key, as a background job (one at a time, survives restarts, atomic daily quota GENERATE_PER_DAY), and stores the result as a subtitle upload marked auto-generated. Video wizard: "Generate subtitles from the audio" (detect or choose the spoken language), then AI-translate to the other languages. Watch page labels tracks "(auto-generated)". Verified live: an 11 s spoken WebM was transcribed to 4 correct English cues in about 3 s. Runs locally in Docker (tcom-language, 127.0.0.1:5001).
- **Database:** the API uses MongoDB Atlas (already configured).
- **Results:** API 100/100 (lint clean), language service pytest 10/10, web Vitest 124/124, real-API Playwright 18/18.
- **Not done:** per-lesson automatic subtitles in the course wizard (the API supports any of the Tutor's videos; the course wizard has no subtitle step yet).

## Real platform completion: Phase 11 (folder layout, Docker, Pages demo), done
- **Layout:**
  - `apps/web` moved to `frontend/`, `apps/api` to `backend/api/`, and `services/language` to `backend/language/`. The moves used git mv, so history is kept.
  - CI workflows, docs and scripts were updated. Dependabot now also covers the API and pip.
- **One-command run (M11):**
  - The root `docker-compose.yml` runs web (3000), API (4000) and the language service (5001), all bound to 127.0.0.1.
  - `frontend/Dockerfile` is multi-stage, with the NEXT_PUBLIC_* values as build arguments. `backend/api/Dockerfile` installs production dependencies only and runs as a non-root user.
  - Secrets come only from the two `.env` files.
- **Fix:** opening the site at `127.0.0.1:3000` made sign-up fail with "Could not reach the server". Two causes:
  - the API allows only `WEB_ORIGIN` (localhost);
  - localhost and 127.0.0.1 are different cookie sites.

  In http mode, `CanonicalHost` now moves a page opened on a loopback address to the API's host name.
- **GitHub Pages demo:** `.github/workflows/pages.yml` builds a static export and deploys it on every push to develop.
  - The build runs in mock mode with `STATIC_EXPORT=true` and base path `/tutorial-com`.
  - Cache Components is turned off for the export only, because Next does not support it there.
  - Limitation: content created in the demo at run time (new submissions, uploads) has no pre-built page.
  - Checked locally: login, explore and course pages load under the base path with no errors.
- **Results:**
  - API: 100/100 tests pass.
  - Web: lint clean, Vitest 124/124.
  - Docker stack checked in the browser: Tutor login works, and automatic subtitles are available through the container network.

## Real platform completion: Phase 12 (hosting on Render), ready, not deployed
- **Split-site support in the API (M11, NFR-11):** new settings, off by default; local and docker compose runs are unchanged.
  - `COOKIE_SAMESITE=none` makes the session cookies `SameSite=None; Secure; Partitioned`.
  - `CORS_ORIGINS` allows extra origins. `WEB_ORIGIN` may now include a path; CORS uses its origin.
  - `TRUST_PROXY` sets Express's trust proxy setting, so rate limits see real visitor addresses.
  - The CSRF token is repeated in the `X-CSRF-Token` response header (exposed through CORS) and removed on sign-out. The frontend stores it, because it cannot read another site's cookie.
- **Render Blueprint:** `render.yaml` defines api, language and web as free Docker services in Singapore. Secrets are entered in the dashboard (`sync: false`). `JWT_SECRET` and the shared `LANGUAGE_SERVICE_KEY` are generated. The web and language containers now listen on `$PORT`.
- **Guide:** docs/DEPLOY_RENDER.md, including the free-plan limits: no persistent disk, sleeping services, the 512 MB tiny model, and Safari's cross-site cookie blocking.
- **Results:**
  - API 102/102: cross-site cookies, the header token, the origin allow-list and the Lax default.
  - Web 125/125: header token used and then cleared on sign-out.

### Demo accounts in the README (2026-12-12, the owner's choice)
- **README:** shows only the demo Student account. Staff logins are given out personally and are not published.
- **Undone at the owner's request:**
  - The rotation of the staff passwords was undone: the Tutor, Checker and Admin accounts use `Demo#Pass123` again.
  - The lock on the demo Student account was reverted (8e919de reverted).
- **Known risk, accepted by the owner:** the shared password is in the public seed.js and git history, so anyone who guesses a staff email can sign in.
- **Staff emails renamed (`npm run rename-account`):** the Tutor, both Checkers and the Admin no longer use the obvious demo addresses. The new emails are not recorded in the repository; the owner has them. seed.js keeps the old addresses, for local and test databases only.

### Render deployment live (2026-12-12)
- **Services:** the Blueprint was applied from develop. There are three free Singapore services:
  - web: https://tutorial-com-web.onrender.com
  - API: https://tutorial-com-api.onrender.com, on Atlas with Brevo
  - language: https://tutorial-com-language.onrender.com, with the tiny model
- **Checked live:** Tutor sign-in across the two sites works. The cookies are SameSite=None, Secure and Partitioned; the CSRF token comes from the header; signed-in pages load; there are no console errors.
- **Catalogue:** the real catalogue is empty until content goes through the publish workflow.
- **Uploads:** on the free plan they are lost on restart or redeploy. A buildFilter per service limits redeploys to changes in that service's own folder.

### GitHub Pages demo live (2026-12-12)
- **Setup:** the owner made the repository public. Pages is enabled with GitHub Actions as the source, the github-pages environment allows develop, and the repository variable PAGES_ENABLED=true is set.
- **Live:** https://babar-malik-18.github.io/tutorial-com/ (mock mode). Checked: login, explore and a course page, with no errors.
- **Secrets:** a scan of the full git history found no keys and no .env files.

### Polish pass (2026-12-12)
- **Sign-in page:** the demo-account buttons and credentials are removed in every mode.
- **Checker:** Review queue (/checker/queue) and Reviewed history (/checker/history) are separate pages. The dashboard shows the KPIs, the next 3 items and links to both (M9-FE-4, J01/J02/J06).
- **Tutor application criteria (owner-defined, Admin-only):** six checks (identity, expertise, experience, sample, communication, conduct) in `TUTOR_CRITERIA` (API constants and `frontend/src/lib/tutorCriteria.js`).
  - The Admin must tick all six to approve; the API refuses an approval without them (400).
  - The ticked list is stored on the application and returned to Admins only, never to the applicant.
- **Social stats:** the watch pages show views, students (courses), likes, comments and "Published … ago"; comments show relative time; course cards show students. All counts are real.
- **Sizing:** at 1024px and wider the root font size is 90%, matching the owner's preferred 90% zoom. This replaces the earlier laptop-only tweak.
- **README:** the Student demo row plus a contact email for staff access.
- **Checked:** API 102/102, Vitest 125/125, lint 0, build OK, mock e2e 47/47, real-API e2e 18/18.

### Cloudinary storage (2026-12-12, D11)
- **What changed:** `src/lib/cloudinaryStorage.js` implements the storage interface. `createStorage(config)` uses it when the three `CLOUDINARY_*` settings are present (all or none), and the server's disk otherwise. Tests never use it.
- **Privacy:** files are *authenticated* assets with no public URL. The API keeps its access checks and fetches the files through short signed URLs, server-side only. Range requests (seeking) are passed through.
- **Checked live with the owner's account:** a byte-identical round trip for a 1 MB MP4, range reads, a subtitle round trip, no public URL, the 413 limit and clean-up. The self-test folder was confirmed empty afterwards. 6 unit tests are added (no network).
- **Render:** render.yaml lists the three keys (`sync: false`, entered in the dashboard) and sets `UPLOAD_MAX_BYTES=104857600` (free-plan video limit). The frontend still shows the 500 MB limit (D11); the server refuses larger files with 413.

### Email over HTTPS (2026-12-12, D12)
- **Two blocks:** Brevo paused the owner's account (compliance review), and Render's free plan blocks outgoing SMTP (25, 465, 587) for every provider.
- **Fix:** `createRelayMailer` posts each message over HTTPS to a Google Apps Script web app in the owner's Google account (`docs/email-relay/`). The script sends it from the owner's Gmail.
  - It is used when `MAIL_RELAY_URL` and `MAIL_RELAY_SECRET` are set, and takes priority over SMTP.
  - The secret sits in the script's properties, never in the repository.
  - The limit is about 100 emails a day.
- **Video limit:** lowered to 100 MB in the form, the server default and `.env.example` (Cloudinary free plan).
- **Checked:** API 109/109, web 125/125, lint, build.

### Thumbnails, Latest videos, clearer player errors (2026-12-12)
- **Thumbnails (M3-FE-1):** the upload wizard's Details step offers three frames taken from the chosen video in the browser, plus "Upload thumbnail" (JPG/PNG/WebP, up to 10 MB).
  - Every image is re-encoded in the browser to a 1280×720 JPEG (centre-cropped, metadata stripped) and saved through `PUT /uploads/thumbnail` (at most 2 MB, checked by its real bytes).
  - Courses take an uploaded picture.
  - The content stores `thumbnail: { uploadId, mimeType }`, which must be the Tutor's own upload.
- **Serving:** `GET /thumbnails/:id` is public only while the content is Published (cached for a day). Drafts load through `/media`, which applies the usual access rules. Catalogue items carry `thumbnailId`.
- **UI:**
  - Course cards, the new `VideoCard` (Explore and Home), and the player poster all show the thumbnail.
  - The home page has a **Latest videos** row, shown even when no course is published.
  - The demo mode keeps a small data-URL copy.
- **Player errors:** the player now asks the server why a video failed: missing file (404), expired sign-in (401) or not enrolled (403).
  - "Ethan in HUT" fails because its file was on Render's wiped disk, from before Cloudinary. The Tutor must upload it again.
- **Checked:** API 111/111, web 128/128, lint, build, mock e2e 47/47, real-API e2e 18/18 (including frame capture, the public thumbnail, the home card and the poster).

### Edit published content, tutor profiles, discovery, watch time, demo content (2026-12-12)
- **Edit published content (M3-FE-8, H11–H13; the owner decided: edits go back to review):**
  - Content manager → Edit makes a Draft revision (`POST /content/:id/revise`, or returns the open one) while the original stays live.
  - The revision goes through the normal Checker and Admin review. On Publish, its fields are applied to the original (same id, views, likes, comments, enrolments) and the copy is deleted.
  - Admin and Checker tables mark it "Edit of published". This is how "Ethan in HUT" gets a new file.
- **Theatre mode** lasts for the current video only; every video opens in the default view with the side panel.
- **Tutor profiles (G11):**
  - `/tutors/[tutorId]` shows the name, headline, bio and totals (videos, courses, views, students), with Videos and Courses tabs.
  - Tutor names link there from cards, the watch page and course detail. Explore lists matching tutors.
  - API: `GET /catalog/tutors?q=`, `/catalog/tutors/:id`, `?tutor=` on the course and video lists.
- **Search suggestions (M8-FE-1):** the header box suggests courses, videos and tutors (`GET /catalog/suggest`, keyboard combobox).
- **Up next (M8-FE-5 for videos):** a tab on the video page ranks the same language, then the same Tutor, then the most viewed. No autoplay (D6).
- **Watch time (M9-FE-2):**
  - The player reports seconds actually played (seeks are not counted) to `POST /engage/watch-progress`, which keeps the highest value per viewer and lesson.
  - Counted views are also logged without the viewer (`ViewEvent`).
  - The Tutor dashboard shows a 30-day views-per-day bar chart (hover, plus a table view) and average watched, overall and per content. The demo records neither.
- **Demo content (`backend/api/scripts/demo-content/`):**
  - `make-media.mjs` records slide lessons (4 standalone videos plus a 3-lesson free Python course) with English captions and thumbnails. It needs the Playwright image and ffmpeg; the output is in `out/`, which is git-ignored.
  - `seed-demo-content.js` publishes them through the real API workflow: Tutor submits, Admin forwards, Checker approves, Admin publishes. Accounts come from env vars.
- **Profile form race fixed:** right after sign-in the Edit profile form could open before the saved profile arrived and stay empty (a save would then wipe it). It now refills once the profile loads.
- **Demo content published (2026-12-12):** the four videos and the course are live under Dr. Alan Smith (shared Atlas and Cloudinary, so they show on Render too).
- **Checked:** API 115/115, web 134/134, lint (scripts included), build, mock e2e 48/48, real-API e2e 21/21.

## Unfinished or blocked
- **Not built in the backend:** M10 payments and withdrawals (they need Stripe test keys and supervisor decisions).
- **Supervisor decisions:** six M10 items (revenue formula, view threshold and eligible views, withdrawal policy, payment provider and refunds, Admin user actions, K12 settings), D3 final approval authority, J04 criteria, G12 account deletion, unverified-sign-in restriction.
- **Providers:** AI is configured locally (Gemini, user's key in backend/api/.env). Email goes through the Gmail Apps Script relay over HTTPS. Files are stored in Cloudinary. Payments and payouts are not configured.
- **Not run:** Firefox, WebKit, Lighthouse.
- **Not built:** Report/Complaints (C09, K11; pending a scope ruling).
- **Hosting:** live on Render (free plan), with Cloudinary storage. The free plan sleeps after 15 minutes idle (about a minute to wake).

## Immediate next task
Payments in Stripe test mode (needs the user's Stripe test keys), then Admin extras and hardening. Optionally: per-lesson subtitle upload and translation in the course wizard (the API already supports lesson tracks).
