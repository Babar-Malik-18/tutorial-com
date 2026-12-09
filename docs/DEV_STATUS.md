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
- Vitest: 67/67 passing (`tests/lib`, `mockApi` including review, submissions, subtitles, AskTutor, verification, reset, Tutor applications, profile, settings, privacy, notifications and activity, `components`).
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
2. ~~Tutor upload and course wizards (H01–H09)~~: done. Not built: edit of Submitted or Published content (H11–H13, M3-FE-8; the re-review policy needs supervisor approval), delete confirmation page (H14), drag-and-drop ordering.
3. ~~Watch page (C01–C04)~~: done, on demo playback. Not built:
   - a standalone video watch page: the catalogue has courses only
   - real WebVTT, real AI replies and reply-language selection (M6-FE-9), which need the Phase 5 services
   - AskTutor recommended resources (M6-FE-5, E03) and the full chat history page (M6-FE-8, E01/E02)
   - like, comment, share, notes and playlists (M4-FE-2/3/5)
4. ~~Remaining auth screens and the Tutor application~~: done on the mock adapter. Real email delivery, password hashing, lockout after failed sign-ins (5 tries for 15 minutes in the design notes), session cookies and CSRF arrive with the backend (Phase 4/5).
5. ~~Profile, settings and notifications~~: done on the mock adapter. Not built: watch history (C10), playlists and liked videos (G02, G10), the public Tutor profile (G11), account deletion or deactivation (G12, open question), email notifications (needs the email service).
6. **Monetization (I01–I04) and Admin extras** (K05 users, K08 payments, K09 withdrawals, K12 policy settings).
7. **Phase 3:** Playwright e2e for every role, axe, 360 px responsive checks.
8. **Phase 4 onward:** backend.

## Open questions (supervisor)
- Provisional security decision, not an SRS requirement: an unverified account cannot sign in until its email is verified. Needs supervisor confirmation.
- Provisional account choices (listed under Profile, settings and notifications): picture limit, notification categories and events, activity events, no mandatory notices.
- J04 review criteria are not approved. The SRS (p.69) lists only *proposed* criteria, so the review form records a recommendation and comments only, with no criteria checklist.
- D3, the final approval authority, is still unconfirmed (E-1). It is implemented as "Checker recommends, Admin decides".

## Immediate next task
Remaining task 6: Monetization and Admin extras (I01–I04 Tutor monetization, earnings and withdrawals; K05 users, K08 payments, K09 withdrawals, K12 policy settings; M10, working assumptions D5/D18). Alternatively, Phase 3 verification first. Check the SRS section for M10 before starting.
