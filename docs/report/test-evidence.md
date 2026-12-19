# 2. Test evidence

Results are from 15–19 December 2026 (`develop` up to a875c95; last release to `main`: 452a5bc). Every suite also runs automatically on GitHub Actions on each push to `develop` and `main`.

## 2.1 Summary

| Suite | Tool | What it checks | Result |
|---|---|---|---|
| API tests | Vitest + Supertest, in-memory MongoDB server | Every API module through real HTTP requests: rules, roles, validation, error envelopes | **144 / 144** pass (15 files) |
| Language service tests | pytest | Subtitle generation service: service key, health check, input checks, unreadable audio, and how words are grouped into subtitle cues (sentence ends, pauses, Chinese text) | **10 / 10** pass |
| Web unit and component tests | Vitest, jsdom, Testing Library | Validation helpers, the API adapters, change detection, paging, UI components | **160 / 160** pass (16 files) |
| Browser tests, demo build | Playwright | Complete user journeys for all four roles on the demo (mock) build, including accessibility (axe) and 360 px layout | **60 / 60** pass in **Chromium, Firefox and WebKit** |
| Browser tests, real API | Playwright | The web app against the running API and database, through the `/api/v1` relay as deployed: sign-up, catalogue, learning, editing, media, policy | **23 / 23** pass in Chromium and WebKit |
| Live sign-in check | Playwright | Signing in on the live site and staying signed in after a reload | Passes in Chromium, Firefox and WebKit (19 Dec 2026) |
| Load test | k6 | 100 concurrent users (section 2.5) | P95 286 ms, 0 failed requests |
| Static checks | ESLint | Code rules for the web app and the API | 0 problems |
| Production build | Next.js | The web app builds for production | Passes |
| Lighthouse | Chrome Lighthouse (demo build) | Performance, accessibility, best practices, SEO | 92–96, 100, 100, 100 |

The three browser engines cover the browsers named in NFR-20: Chromium (Chrome and Edge), Firefox, and WebKit (Safari).

## 2.2 Continuous integration

| Workflow | Runs | Trigger |
|---|---|---|
| Web CI | lint, unit tests, production build, browser tests on the demo build, then a build and browser tests against the real API | every push and pull request to `develop` and `main` |
| API CI | lint, API tests | same |
| Language CI | pytest | same |
| Repository hygiene | blocks committed secrets, `.env` files and oversized files | same |

All four workflows were green on the release commit. Dependabot proposes dependency updates weekly; each update runs the same checks before it is merged.

## 2.3 What the suites cover

**API tests** (`backend/api/tests/`): one file per module.
- `auth`, `account`: sign-up, email codes, sign-in lockout, sessions, sign-out, password and email change.
- `profile`: profile, privacy and notifications.
- `content`, `media`, `vtt`, `cloudinary`: the upload and review workflow, editing published content, files, subtitles.
- `catalog`: search and discovery.
- `learning`: enrolment and progress.
- `asktutor`: the AI assistant.
- `autosubtitles`: automatic subtitles.
- `staff`, `governance`: Checker accounts, warnings, reports and appeals.
- `policy`: the monetization policy settings.
- `mail`: email delivery.

**Browser tests on the demo build** (`frontend/e2e/`):
- `auth`: sign-up, verification, sign-in, sign-out, password reset.
- `wizards-review`: video and course wizards, then forward, review, publish and return.
- `review-queue`: urgent work and course review progress.
- `watch`, `watch-features`: playback, subtitles, AskTutor, progress, chapters, mini player, autoplay, follow.
- `engagement`: history, likes, comments, playlists, notes.
- `discovery`: search.
- `governance`, `staff`: reports, appeals, ratings, Checker management.
- `m10`, `admin-settings`: demo payments and policy.
- `smoke`, `links`: every key route loads for each role without console errors, and no broken links.
- `a11y-responsive`: axe accessibility checks and no horizontal overflow at 360 px for every role.

**Browser tests on the real API** (`frontend/e2e-http/`):
- `api-flows`, `account`: account flows.
- `catalogue`, `discovery`: catalogue and search.
- `learning`: enrolment and progress.
- `editing`: editing published content (video locked, what changed, review).
- `media`: uploads and playback.
- `policy`: policy settings.

## 2.4 Security review

An automated security review of the edit-review feature (15–16 December) reported seven issues. All were fixed, with a test added for each:
- full change text is shown, so no change hides past a cut-off;
- lessons moved between sections are reported;
- an edit whose original was removed cannot be published;
- a Checker's recommendation cannot be erased by withdrawing;
- the Administrator's decision is bound to the version they opened;
- a stale concurrent save is refused.

## 2.5 Performance and load (19 December 2026)

**Setup.** k6 load test, run on the development PC (12 CPU cores, Docker with 8 GB of memory), through the web app's `/api/v1` relay as deployed:
- The API ran on an in-memory MongoDB with its rate limits relaxed (test mode), so the limits did not reject the simulated traffic.
- 100 virtual users: 30 s ramp-up, 2 minutes at 100 users, 15 s ramp-down, with 1 s of thinking time per round.
- All users shared one demo Student account, each with its own session.
- In each round a user listed the catalogue, searched, opened a course, enrolled, listed their courses, opened a lesson, marked it complete and requested the start of its video; 1 round in 10 also posted a comment.

| Requirement | Target | Result |
|---|---|---|
| NFR-07 API response time, 100 concurrent users | P95 ≤ 2.5 s | **P95 286 ms** (median 110 ms, P99 385 ms, max 966 ms); 55,284 requests, **0 failed** |
| NFR-24 Scalability: same load, no data corruption | Targets met, no corruption | Every check passed (48,363 / 48,363). **721 comments acknowledged, 721 stored, 0 duplicates** (counted in the database) |
| NFR-09 Playback start | ≥ 99% succeed | **6,806 / 6,806 (100%)** video range requests answered (206); real playback is also checked by the real-API browser tests in Chromium and WebKit |
| NFR-10 AI response time | P95 ≤ 10 s | **P95 2.0 s** (median 1.4 s, max 2.2 s); 20 / 20 questions answered by Gemini 2.5 Flash, including Urdu, Hindi and Chinese |

**Limits of these figures:**
- The free hosting plan is far smaller than the PC (Render free: 0.1 CPU and 512 MB per service), so the live site is slower and cannot carry this load. These figures show what the software can do, not what the free plan can do.
- AI times depend on Google's service at the time of the test.

**Finding:** a lesson's comment list returns the newest 300 comments, so older comments are not shown once a lesson has more than 300.

## 2.6 Not tested

- **Usability study with representative users** (NFR-04).
- **Load on the live free plan**: not run, to stay within the free plan's limits.
- **Backup and restore** (NFR-03, 27): there is no backup procedure.
- **Payments** (NFR-26): payments are deferred.
