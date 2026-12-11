# Tutorial.com web app (`frontend`)

Next.js 16 frontend (JavaScript, App Router, Tailwind CSS 4). In Phase 1 it runs on **mock data**: no backend, no real payments, no real accounts.

## Commands

Run from `frontend` with Node.js 24:

| Command | What it does |
|---|---|
| `npm ci` | Install exact dependencies from the lockfile |
| `npm run dev` | Development server at http://localhost:3000 |
| `npm run lint` | ESLint (Next.js core-web-vitals rules) |
| `npm test` | Vitest unit and component tests (jsdom) |
| `npm run build` | Production build (prerenders every route) |
| `npm start` | Serve the production build |

Optional: copy `.env.example` to `.env.local`. The defaults need no configuration.

## Demo accounts (mock mode only)

The sign-in page shows one-click demo accounts: **Student**, **Tutor** (also a Student), **Content Checker** and **Admin**. Any email from the demo list signs in; passwords are not checked. Sessions and progress are kept in the browser's localStorage. A banner marks this mode as **not secure**. Real authentication arrives in Phase 5.

Sandbox checkout cards: `4242 4242 4242 4242` succeeds; any card ending `0002` is declined. Use any future expiry and any 3-digit CVC.

## Structure

```
src/
  app/
    (auth)/           login, signup
    (student)/        home, explore, courses/[courseId], learn player, checkout, my-courses, dashboard
    studio/           Tutor dashboard
    checker/          Content Checker dashboard and review queue
    admin/            Admin dashboard and content approvals
  components/
    ui/               Button, fields, Card, Badge, StatusPill, ProgressBar, Tabs, Modal, DataTable...
    layout/           AppShell (one shell for all roles), navigation config, RequireRole guard
    course/           CourseCard, Curriculum, enrolment panel, Continue learning
  lib/
    api/              service adapter: `api` = mock or http (NEXT_PUBLIC_API_MODE)
    hooks.js          client hooks over the adapter (useMyLearning, useSubmissions...)
    session/          demo session provider
    format.js, progress.js, validation.js
  mocks/data/         fixtures (catalogue, demo users, review submissions)
tests/                Vitest tests
```

Pages import `api` from `@/lib/api`, never the fixtures, so Phase 5 switches to the Express API by changing `NEXT_PUBLIC_API_MODE`. The role guard is for user experience only: the API enforces access.

## Troubleshooting: Windows Smart App Control

If `npm run dev` or `npm run build` fails with **"An Application Control policy has blocked this file"** (for `next-swc.win32-x64-msvc.node`), Windows Smart App Control is blocking Next.js's native compiler. Vitest's bundler (rolldown) is blocked the same way. Options:

- Run the commands in WSL or a Linux container (CI runs on Linux).
- Or use the WebAssembly fallback, which is slower and webpack only:
  ```bash
  npm install --no-save @next/swc-wasm-nodejs@16.5.1
  NEXT_TEST_WASM_DIR="$PWD/node_modules/@next/swc-wasm-nodejs" npx next build --webpack
  ```
  `next.config.mjs` applies the Tailwind loader under webpack too. `NEXT_TEST_WASM_DIR` is an unstable Next.js variable: use this for local checks only.

**End-to-end tests (Playwright)** run against a production build: `npm run build && npm run test:e2e`. On Windows with Smart App Control, run them in Docker: build an image from `node:24-bookworm-slim` that runs `npx playwright install --with-deps chromium` with `PLAYWRIGHT_BROWSERS_PATH=/pw-browsers`, mount `frontend` and a work volume, run `npm run build`, then `npx playwright test`. Browser tests are not part of GitHub Actions yet.

Changing Smart App Control is a personal security decision. This project does not require it.
