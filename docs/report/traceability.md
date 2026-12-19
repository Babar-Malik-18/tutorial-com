# 1. Requirement traceability

This section maps every functional requirement of the SRS/SDS V4 Final, and every requirement added by Amendment v1.1, to the code that implements it and the automated tests that check it. Status reflects `develop` and `main` at release 452a5bc (16 December 2026).

**How to read the tables**
- **Status:** *Implemented* means built, running on the real API and covered by tests. *Demo only* means a labelled screen on the demo (mock) build with no server behind it. *Partly* and *Not built* are explained in the Notes column.
- **Implementation:** the main source files that cite the requirement ID in a comment. `api/` is `backend/api/`, `web/` is `frontend/` and `language/` is `backend/language/`. "+3" means three more files cite it.
- **Tests naming it:** test files whose test names or comments cite the ID. Many other tests exercise the same behaviour without naming the ID, so this column is a lower bound. Test suites are described in [test-evidence.md](test-evidence.md).

**V4 Final summary (72 requirements):** Implemented: 64 · Demo only: 7 · Not built: 3 · Partly: 1.

All the gaps are in M10 (payments, deferred by decision D13 until the supervisor settles the six open monetization items) and M11-FE-6 (backups).

## 1.1 V4 Final functional requirements

### M1 User management

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M1-FE-1 | User Registration | Implemented | `api/src/routes/auth.js`, `api/src/lib/password.js` +1 | API: `api/tests/auth.test.js`; unit: `web/tests/mockApi.test.js`; e2e: `web/e2e/auth.spec.js`; e2e-API: `web/e2e-http/api-flows.spec.js` |  |
| M1-FE-2 | User Login | Implemented | `api/src/routes/auth.js`, `api/src/models/index.js` +4 | API: `api/tests/auth.test.js`; e2e: `web/e2e/auth.spec.js` | Also Google sign-in (v1.1); needs Google keys on the server. |
| M1-FE-3 | Password Reset | Implemented | `api/src/routes/auth.js`, `api/src/lib/mailer.js` +6 | API: `api/tests/auth.test.js` +1; unit: `web/tests/mockApi.test.js`; e2e: `web/e2e/auth.spec.js`; e2e-API: `web/e2e-http/api-flows.spec.js` |  |
| M1-FE-4 | Role-Based Access Control | Implemented | `api/src/routes/admin.js`, `api/src/routes/applications.js` +5 | API: `api/tests/auth.test.js` +1; unit: `web/tests/finance.test.js` | Enforced by the API; the web app hides areas for convenience only. |
| M1-FE-5 | Secure Logout | Implemented | `api/src/routes/auth.js`, `api/src/models/index.js` +6 | API: `api/tests/account.test.js` +1; e2e: `web/e2e/auth.spec.js` |  |
| M1-FE-6 | Email Verification | Implemented | `api/src/routes/auth.js`, `api/src/lib/mailer.js` +5 | API: `api/tests/auth.test.js` +1; unit: `web/tests/mockApi.test.js`; e2e: `web/e2e/auth.spec.js`; e2e-API: `web/e2e-http/api-flows.spec.js` |  |

### M2 Profile and settings

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M2-FE-1 | Profile Creation and Management | Implemented | `api/src/routes/profile.js`, `api/src/models/index.js` +4 | API: `api/tests/profile.test.js` |  |
| M2-FE-2 | Update Personal Information | Implemented | `api/src/models/index.js`, `web/src/app/(account)/settings/profile/page.js` +1 | — |  |
| M2-FE-3 | Content Preferences | Implemented | `api/src/models/index.js`, `web/src/app/(account)/settings/preferences/page.js` +2 | — |  |
| M2-FE-4 | Account Settings Management | Implemented | `api/src/routes/account.js`, `api/src/routes/auth.js` +8 | API: `api/tests/account.test.js` +1; e2e-API: `web/e2e-http/account.spec.js` |  |
| M2-FE-5 | Profile Picture Management | Implemented | `api/src/lib/constants.js`, `api/src/app.js` +4 | — |  |
| M2-FE-6 | Privacy Settings | Implemented | `api/src/routes/catalog.js`, `api/src/routes/profile.js` +4 | API: `api/tests/profile.test.js` |  |
| M2-FE-7 | Account Activity History | Implemented | `api/src/lib/notify.js`, `web/src/app/(account)/settings/activity/page.js` +1 | — |  |

### M3 Content and review

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M3-FE-1 | Upload Educational Videos | Implemented | `api/src/routes/content.js`, `api/src/routes/media.js` +9 | API: `api/tests/content.test.js` +1; unit: `web/tests/lib.test.js` +3; e2e: `web/e2e/wizards-review.spec.js`; e2e-API: `web/e2e-http/media.spec.js` |  |
| M3-FE-2 | Forward Content for Review | Implemented | `api/src/routes/content.js`, `web/src/app/admin/approvals/ContentApprovals.js` +3 | API: `api/tests/content.test.js`; unit: `web/tests/mockApi.test.js`; e2e: `web/e2e/wizards-review.spec.js` | The Administrator forwards to a Content Checker (at most 5 items each, BR-21). |
| M3-FE-3 | Content Checker Review | Implemented | `api/src/routes/content.js`, `web/src/app/checker/CheckerDashboard.js` +4 | unit: `web/tests/mockApi.test.js`; e2e: `web/e2e/wizards-review.spec.js` | Per-lesson review progress for courses (added after v1.1). |
| M3-FE-4 | Review Comments and Recommendation | Implemented | `api/src/routes/content.js`, `web/src/app/checker/CheckerDashboard.js` +6 | API: `api/tests/media.test.js`; unit: `web/tests/mockApi.test.js`; e2e: `web/e2e/wizards-review.spec.js` |  |
| M3-FE-5 | Verify Content Approval Status | Implemented | `api/src/routes/content.js`, `web/src/app/admin/approvals/ContentApprovals.js` +6 | unit: `web/tests/mockApi.test.js`; e2e: `web/e2e/wizards-review.spec.js` | The Checker recommends, the Administrator decides (D3), or decides directly. |
| M3-FE-6 | Delete Content | Implemented | `api/src/routes/content.js`, `web/src/app/admin/content/AllContent.js` +6 | unit: `web/tests/content.test.js` |  |
| M3-FE-7 | Content Status Notifications | Implemented | `web/src/app/(account)/notifications/page.js`, `web/src/app/studio/TutorDashboard.js` | — |  |
| M3-FE-8 | Edit Uploaded Content | Implemented | `api/src/routes/content.js`, `api/src/routes/media.js` +9 | API: `api/tests/content.test.js`; unit: `web/tests/changes.test.js` +2; e2e-API: `web/e2e-http/discovery.spec.js` +1 | Changed after v1.1: see open-questions.md, section 3. |
| M3-FE-9 | Categorize Videos | Implemented | `api/src/routes/content.js`, `web/src/app/studio/new/SubmissionWizard.js` +3 | unit: `web/tests/lib.test.js`; e2e: `web/e2e/wizards-review.spec.js` | The Tutor picks the category; the Checker does not change it. |
| M3-FE-10 | Manage Uploaded Courses | Implemented | `api/src/routes/content.js`, `web/src/app/studio/content/ContentManager.js` +4 | unit: `web/tests/content.test.js` +2; e2e: `web/e2e/wizards-review.spec.js` |  |

### M4 Watching and engagement

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M4-FE-1 | Watch Educational Videos | Implemented | `api/src/routes/learning.js`, `api/src/routes/media.js` +8 | API: `api/tests/media.test.js`; unit: `web/tests/uploadsHttp.test.js`; e2e: `web/e2e/wizards-review.spec.js`; e2e-API: `web/e2e-http/media.spec.js` |  |
| M4-FE-2 | Like, Comment and Share Videos | Implemented | `api/src/routes/learning.js`, `web/src/app/(student)/liked/LikedVideos.js` +6 | API: `api/tests/learning.test.js`; unit: `web/tests/engage.test.js` +1; e2e-API: `web/e2e-http/learning.spec.js` | Comment replies, pins and likes added in v1.1 (M4-FE-8). |
| M4-FE-3 | Save Videos to Playlists | Implemented | `api/src/models/index.js`, `web/src/app/(student)/playlists/Playlists.js` +6 | unit: `web/tests/engage.test.js` |  |
| M4-FE-4 | Maintain Watch History | Implemented | `api/src/routes/learning.js`, `api/src/models/index.js` +5 | unit: `web/tests/engage.test.js` |  |
| M4-FE-5 | Download Related Notes | Implemented | `api/src/routes/catalog.js`, `api/src/routes/content.js` +7 | API: `api/tests/media.test.js`; e2e: `web/e2e/wizards-review.spec.js` |  |

### M5 Courses and progress

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M5-FE-1 | Enrol in Courses | Implemented | `api/src/routes/catalog.js`, `api/src/routes/learning.js` +7 | API: `api/tests/catalog.test.js` +1; unit: `web/tests/catalogHttp.test.js` +1; e2e-API: `web/e2e-http/catalogue.spec.js` +1 | Free courses only on the real API; paid enrolment waits for M10. |
| M5-FE-2 | Track Learning Progress | Implemented | `web/src/app/(student)/courses/[courseId]/learn/[lessonId]/page.js`, `web/src/app/(student)/my-courses/page.js` +2 | unit: `web/tests/lib.test.js` |  |
| M5-FE-3 | Mark Lessons Completed | Implemented | `web/src/app/(student)/courses/[courseId]/learn/[lessonId]/page.js`, `web/src/lib/progress.js` | — |  |
| M5-FE-4 | View Enrolled Course History | Implemented | `web/src/app/(student)/my-courses/page.js`, `web/src/lib/progress.js` | — |  |

### M6 AskTutor (AI)

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M6-FE-1 | AI Chat Assistant | Implemented | `api/src/routes/asktutor.js`, `web/src/app/(student)/asktutor/AskTutorHub.js` +3 | API: `api/tests/asktutor.test.js` | Google Gemini through the API (D9), with per-user limits. |
| M6-FE-2 | Ask Video-Related Questions | Implemented | `api/src/routes/asktutor.js` | — |  |
| M6-FE-3 | Context-Aware Responses | Implemented | `api/src/routes/asktutor.js` | — |  |
| M6-FE-4 | Interact with Subtitles Using AI | Implemented | `web/src/components/watch/SmartPlayer.js`, `web/src/components/watch/WatchExperience.js` | — |  |
| M6-FE-5 | Recommend Learning Resources | Implemented | `api/src/routes/asktutor.js`, `web/src/lib/api/mock/index.js` +1 | API: `api/tests/asktutor.test.js`; unit: `web/tests/mockApi.test.js` |  |
| M6-FE-6 | Explain Difficult Concepts | Implemented | `api/src/models/index.js` | — |  |
| M6-FE-7 | Rate AI Responses | Implemented | `api/src/models/index.js`, `web/src/lib/api/mock/index.js` | — |  |
| M6-FE-8 | Maintain Chat History | Implemented | `api/src/routes/asktutor.js`, `web/src/lib/api/http/asktutor.js` | API: `api/tests/account.test.js` +1 |  |
| M6-FE-9 | Multilingual AI Communication | Implemented | — | unit: `web/tests/mockApi.test.js` | Replies in the five subtitle languages (D8). |

### M7 Subtitles and translation

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M7-FE-1 | Multilingual Subtitles | Implemented | `web/src/app/studio/new/SubmissionWizard.js`, `web/src/components/watch/SmartPlayer.js` +2 | API: `api/tests/media.test.js`; e2e-API: `web/e2e-http/media.spec.js` |  |
| M7-FE-2 | Select Preferred Language | Implemented | `web/src/app/(account)/settings/preferences/page.js`, `web/src/lib/api/mock/index.js` | — |  |
| M7-FE-3 | Translate Learning Content | Implemented | `api/src/routes/subtitles.js`, `api/src/lib/ai.js` +4 | API: `api/tests/asktutor.test.js`; e2e-API: `web/e2e-http/media.spec.js` |  |
| M7-FE-4 | Generate Subtitles Automatically | Implemented | `api/src/routes/media.js`, `api/src/routes/subtitles.js` +10 | API: `api/tests/autosubtitles.test.js` +1; unit: `web/tests/uploadsHttp.test.js`; e2e: `web/e2e/wizards-review.spec.js`; e2e-API: `web/e2e-http/media.spec.js` | faster-whisper in the language service (D10), output WebVTT. |
| M7-FE-5 | Switch Language During Playback | Implemented | `web/src/components/watch/SmartPlayer.js`, `web/src/components/watch/WatchExperience.js` +1 | e2e-API: `web/e2e-http/media.spec.js` |  |

### M8 Search and discovery

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M8-FE-1 | Search Videos and Courses | Implemented | `api/src/routes/catalog.js`, `api/src/routes/media.js` +6 | API: `api/tests/catalog.test.js` +1; unit: `web/tests/catalogHttp.test.js` +2; e2e: `web/e2e/discovery.spec.js`; e2e-API: `web/e2e-http/discovery.spec.js` |  |
| M8-FE-2 | Personalized Recommendations | Implemented | `web/src/lib/api/http/catalog.js`, `web/src/lib/api/mock/index.js` +2 | — |  |
| M8-FE-3 | Trending Content | Implemented | `api/src/routes/catalog.js`, `web/src/lib/api/http/catalog.js` +2 | API: `api/tests/catalog.test.js` |  |
| M8-FE-4 | Filter by Category | Implemented | `api/src/routes/catalog.js`, `web/src/app/(student)/explore/page.js` +3 | API: `api/tests/catalog.test.js` |  |
| M8-FE-5 | Recommend Related Courses | Implemented | `web/src/app/(student)/courses/[courseId]/page.js`, `web/src/lib/api/mock/index.js` +2 | — | Computed in the web app from the catalogue. |
| M8-FE-6 | Keyword Search | Implemented | `api/src/routes/catalog.js`, `web/src/app/(student)/explore/page.js` +3 | API: `api/tests/catalog.test.js` |  |
| M8-FE-7 | Recently Viewed Content | Implemented | `web/src/app/(student)/history/WatchHistory.js`, `web/src/app/(student)/history/page.js` +3 | unit: `web/tests/engage.test.js` |  |

### M9 Dashboards and notifications

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M9-FE-1 | Student Dashboard | Implemented | `web/src/app/(student)/dashboard/page.js` | — |  |
| M9-FE-2 | Tutor Analytics Dashboard | Implemented | `api/src/routes/analytics.js`, `api/src/routes/learning.js` +11 | API: `api/tests/learning.test.js` |  |
| M9-FE-3 | Important Update Notifications | Implemented | `api/src/routes/profile.js`, `api/src/app.js` +4 | API: `api/tests/auth.test.js` |  |
| M9-FE-4 | Central Dashboard Access | Implemented | `api/src/lib/auth.js`, `web/src/app/admin/AdminDashboard.js` +6 | — |  |
| M9-FE-5 | Course Completion Statistics | Implemented | `api/src/routes/analytics.js`, `web/src/app/(student)/dashboard/page.js` +2 | API: `api/tests/learning.test.js` |  |
| M9-FE-6 | Notification Preferences | Implemented | `api/src/routes/profile.js`, `api/src/lib/notify.js` +4 | — |  |

### M10 Monetization

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M10-FE-1 | Purchase Paid Courses | Demo only | `web/src/app/(student)/checkout/[courseId]/page.js`, `web/src/app/(student)/courses/[courseId]/page.js` +2 | — | Sandbox checkout in the demo build only (D13). The real API refuses paid enrolment (402). |
| M10-FE-2 | Manage Student Payments | Demo only | `web/src/app/admin/payments/PaymentsList.js`, `web/src/app/admin/payments/page.js` +2 | unit: `web/tests/finance.test.js` | Labelled demo screens on the mock adapter; no backend (deferred, needs supervisor decisions). |
| M10-FE-3 | Distribute Tutor Revenue Share | Not built | — | — | Deferred with payments (D13): no payment provider. |
| M10-FE-4 | Track Views and Engagement | Partly | `web/src/app/studio/page.js` | — | Views and watch time are recorded for Tutor analytics (M9-FE-2); eligibility rules await supervisor decisions. |
| M10-FE-5 | Check Monetization Eligibility | Demo only | `web/src/app/studio/earnings/EarningsView.js`, `web/src/app/studio/earnings/page.js` +3 | — | Labelled demo screens on the mock adapter; no backend (deferred, needs supervisor decisions). |
| M10-FE-6 | Calculate Tutor Earnings | Demo only | `web/src/app/studio/earnings/EarningsView.js`, `web/src/app/studio/earnings/page.js` +1 | unit: `web/tests/finance.test.js` | Labelled demo screens on the mock adapter; no backend (deferred, needs supervisor decisions). |
| M10-FE-7 | View Earnings and Payment History | Demo only | `web/src/app/studio/earnings/EarningsView.js`, `web/src/app/studio/earnings/page.js` +3 | unit: `web/tests/finance.test.js` | Labelled demo screens on the mock adapter; no backend (deferred, needs supervisor decisions). |
| M10-FE-8 | Request Withdrawals | Demo only | `web/src/app/studio/withdrawals/WithdrawalsView.js`, `web/src/app/studio/withdrawals/page.js` +2 | unit: `web/tests/finance.test.js` | Labelled demo screens on the mock adapter; no backend (deferred, needs supervisor decisions). |
| M10-FE-9 | Approve Withdrawal Requests | Demo only | `web/src/app/admin/withdrawals/WithdrawalQueue.js`, `web/src/app/admin/withdrawals/page.js` +3 | unit: `web/tests/finance.test.js` | Labelled demo screens on the mock adapter; no backend (deferred, needs supervisor decisions). |
| M10-FE-10 | Secure Payment Processing | Not built | — | — | Deferred with payments (D13): no payment provider. |

### M11 Deployment and system

| ID | Requirement | Status | Implementation | Tests naming it | Notes |
|---|---|---|---|---|---|
| M11-FE-1 | Prepare System for Deployment | Implemented | `render.yaml, docker-compose.yml` | — |  |
| M11-FE-2 | Optimize System Performance | Implemented | `web/next.config.mjs` | — | Lighthouse on the demo build: performance 92–96. |
| M11-FE-3 | Integrate System Features | Implemented | `web/src/lib/api/http/index.js` | — |  |
| M11-FE-4 | Secure Logout Across the System | Implemented | `api/src/routes/auth.js` | — | Ending all sessions raises a session version; reuse of a refresh token revokes every session. |
| M11-FE-5 | Cloud Deployment | Implemented | `render.yaml, docs/DEPLOY_RENDER.md` | — | Render (free plan), MongoDB Atlas, Cloudinary. |
| M11-FE-6 | Backup and Recovery | Not built | — | — | No backup procedure: the free Atlas tier has no automated backups. |

## 1.2 Requirements added by Amendment v1.1

Amendment v1.1 (14 December 2026, pending supervisor sign-off) adds the following requirements. All are implemented.

| ID | Requirement (short) | Status |
|---|---|---|
| M1-FE-7 | Password change needs the current password and an emailed 6-digit code; other sessions end | Implemented |
| M1-FE-8 | Email change confirmed by a code to the new address; the old address can undo it | Implemented |
| M1-FE-9 | Content Checkers ask the Administrator to change their password or email | Implemented |
| M2-FE-8 | Follow or unfollow a Tutor; followers are notified of new content (replaces Subscribe) | Implemented |
| M3-FE-11 | Drag-and-drop ordering of sections and lessons, with keyboard buttons | Implemented |
| M3-FE-12 | Chapters on a video or lesson (at most 50), shown on the seek bar and in a list | Implemented |
| M4-FE-6 | Share through apps, the device share sheet or a copied link | Implemented |
| M4-FE-7 | Player on phones: full screen, landscape, tap and double-tap controls | Implemented |
| M4-FE-8 | Tutor replies to and pins comments; learners like comments | Implemented |
| M4-FE-9 | Mini player while browsing; keyboard shortcuts list | Implemented |
| M4-FE-10 | "Continue watching" and "Recommended for you" on the home page | Implemented |
| M4-FE-11 | Autoplay of the next lesson with a cancelable countdown and an off switch | Implemented |
| M8-FE-8 | Search suggestions as the user types: Tutors first, then courses and videos | Implemented |
| M9-FE-7 | Administrator's user list sortable by newest, oldest, learners, courses or name | Implemented |
| M12-FE-1 to M12-FE-7 | Content Checker accounts, workload limit and warnings; content reports, moderation decisions and appeals | Implemented |
| M13-FE-1 to M13-FE-4 | Course ratings by learners who finished, average shown to all, private comments, rankings | Implemented |

Changed in v1.1 and implemented: M1-FE-2 (Google sign-in), M1-FE-6 (6-digit email code), M3-FE-5 (Administrator may decide directly).

## 1.3 Non-functional requirements

| ID | Topic | Evidence | Result |
|---|---|---|---|
| NFR-01 | Reliability: data persistence | 144 API tests run against an in-memory MongoDB server (real database engine, fresh per run) | Met for the tested operations; the 99% rate was not measured statistically |
| NFR-02 | Reliability: error handling | Every API error uses the `{ success, error: { code, message } }` envelope; error cases tested in each API test file | Met for the tested scenarios |
| NFR-03 | Recovery: backup and restore | — | **Not met:** no backup procedure (free Atlas tier) |
| NFR-04 | Usability: core task completion | — | **Not measured:** needs a study with representative users |
| NFR-05 | Usability: feedback and errors | Browser tests check field errors in the wizards, sign-up, settings and admin forms | Met for the tested forms |
| NFR-06 | Accessibility | axe checks with no serious or critical violations at 360 px on the tested routes; Lighthouse accessibility 100 (demo build) | Met for the tested routes |
| NFR-07 | Performance: common requests | k6 load test, 100 concurrent users through the relay (test-evidence.md, 2.5) | **Met:** P95 286 ms (target 2.5 s), 0 failed requests; measured on the development PC, not the free plan |
| NFR-08 | Performance: initial page load | Lighthouse performance 92–96 (demo build) | Met on the demo build; the live free plan sleeps after 15 minutes idle |
| NFR-09 | Performance: video playback start | 6,806 video range requests under the 100-user load; real playback in the real-API browser tests | **Met:** 100% succeeded (target 99%) |
| NFR-10 | Performance: AI response time | 20 representative questions to Gemini 2.5 Flash (four languages) | **Met:** P95 2.0 s (target 10 s), 20 / 20 answered; AI timeouts show the ERR-02 message |
| NFR-11 | Security: authentication and sessions | httpOnly, first-party SameSite=Lax cookies, CSRF token, lockout after 5 failed sign-ins for 15 minutes, refresh-token rotation; `api/tests/auth.test.js`, `account.test.js` | Met |
| NFR-12 | Security: credential protection | Passwords hashed with scrypt and a random salt (`api/src/lib/security.js`) | Met |
| NFR-13 | Security: role authorization | Every role check enforced by the API; role tests in each API test file | Met |
| NFR-14 | Security: input validation | Request bodies validated with zod schemas; invalid input returns 400 with field errors | Met |
| NFR-15 | Privacy: access to personal data | Privacy settings and cross-user tests (`api/tests/profile.test.js`); reporters anonymous to staff | Met for the tested cases |
| NFR-16 | Privacy: data sent to the AI | AskTutor sends the lesson's title, description and subtitles, the catalogue titles (for recommendations), the question and the last 6 messages; no name, email or other account details | Met |
| NFR-17 | Maintainability: modularity | Separate web, API and language services; one API adapter in the web app | Met |
| NFR-18 | Maintainability: documentation | OpenAPI 3.1 file `docs/api/openapi.yaml` (112 paths); READMEs per service | Met |
| NFR-19 | Maintainability: testing | Automated tests run in CI on every push (see test-evidence.md) | Met |
| NFR-20 | Compatibility | Browser tests pass in Chromium (Chrome, Edge), Firefox and WebKit (Safari) on the demo build | Met: since 19 Dec 2026 the browser reaches the API through the web app's own `/api/v1` relay, and signing in on the live site was verified in Chromium, Firefox and WebKit |
| NFR-21 | Portability | `docker compose up` runs all three services; Render builds the same Dockerfiles | Met |
| NFR-22 | Availability | Render free plan; services sleep when idle | **Not met** on the free plan; would need a paid plan |
| NFR-23 | Robustness: external services | AI and automatic-subtitle failures show a clear message (ERR-02) and the rest of the app keeps working; email goes through an HTTPS relay where SMTP is blocked | Met for AI and subtitles; not tested for every service; payments not built |
| NFR-24 | Scalability | Same 100-user load test; comments counted in the database afterwards | **Met:** NFR-07 targets held; 721 comments acknowledged, 721 stored, no duplicates |
| NFR-25 | Localization | Five subtitle and AI-reply languages (D8); unsupported languages are refused | Met |
| NFR-26 | Financial integrity | — | Not applicable yet: payments deferred (D13) |
| NFR-27 | Backup integrity | — | **Not met:** no backups (see NFR-03) |
