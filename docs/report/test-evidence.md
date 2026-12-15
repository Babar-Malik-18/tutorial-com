# 2. Test evidence

All results below are from 15–16 December 2026, on `develop` at 8c52a52 (released to `main` as 452a5bc). Every suite also runs automatically on GitHub Actions on each push to `develop` and `main`.

## 2.1 Summary

| Suite | Tool | What it checks | Result |
|---|---|---|---|
| API tests | Vitest + Supertest, in-memory MongoDB server | Every API module through real HTTP requests: rules, roles, validation, error envelopes | **144 / 144** pass (15 files) |
| Language service tests | pytest | Subtitle generation service: service key, health check, input checks, unreadable audio, and how words are grouped into subtitle cues (sentence ends, pauses, Chinese text) | **10 / 10** pass |
| Web unit and component tests | Vitest, jsdom, Testing Library | Validation helpers, the API adapters, change detection, paging, UI components | **160 / 160** pass (16 files) |
| Browser tests, demo build | Playwright | Complete user journeys for all four roles on the demo (mock) build, including accessibility (axe) and 360 px layout | **60 / 60** pass in **Chromium, Firefox and WebKit** |
| Browser tests, real API | Playwright | The web app against the running API and database: sign-up, catalogue, learning, editing, media, policy | **23 / 23** pass (Chromium) |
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

## 2.5 Not tested

- **Load and response-time targets** (NFR-07, 09, 10, 24): no load test was run.
- **Usability study with representative users** (NFR-04).
- **Backup and restore** (NFR-03, 27): there is no backup procedure.
- **Payments** (NFR-26): payments are deferred.
