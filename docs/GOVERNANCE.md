# Project Governance

This document records how scope and decisions are managed for Tutorial.com. **The approved SRS/SDS V4 Final is the single source of truth.** Nothing in this file changes an approved requirement.

## 1. Four kinds of item

| Kind | Meaning | Who can change it |
|---|---|---|
| **Approved requirement** | Anything in SRS V4 Final: M1–M11 functional requirements, UC, BR, NFR, CON, API-01…48 | Nobody, unless the supervisor approves a formal SRS amendment (a new version with a revision-history entry) |
| **Technical decision** | *How* we implement an approved requirement: library choice, folder layout, conventions | The team. Recorded below |
| **Working assumption** | A provisional answer to an open SRS item (a TBD or a conflict), so work can continue | Recorded below. **Replaced by the supervisor's ruling**; the code keeps it configurable |
| **Scope change** | Adds, removes or alters an approved requirement | Team **and** supervisor approval, *before* implementation. Use the "Feature proposal / scope change" issue template |

**Scope reminders:**
- **Excluded by the SRS** (Table 1.1): quizzes, exams, homework, certificates, live classes, real-time streaming, native mobile apps, non-programming subjects, an AI virtual teacher.
- **Included:** progress tracking (M5-FE-2, M5-FE-3, M9-FE-5).

## 2. Technical decisions (team)

| ID | Decision | SRS basis |
|---|---|---|
| D2 | JavaScript (ES2022, ES modules), not TypeScript | TE-01 |
| D7 | Desktop-first, responsive down to 360 px | HI-01, UI-14 |
| D12 | Email through Nodemailer; Mailpit locally | SI-07 |
| D15 | Mongoose ODM | Table 5.1 |
| D16 | Recharts for dashboards | M9 |
| D19 | Monorepo with npm workspaces (`frontend`, `backend/api`, `backend/language`) | — |
| D20 | Private repository on a personal account | §5.5.3 |
| — | Node.js 24 LTS, Express 5, Tailwind CSS 4, Vitest/Playwright/pytest | Versions were TBD in the SRS |

## 3. Working assumptions (pending supervisor approval)

| ID | Working assumption | SRS item | Status |
|---|---|---|---|
| D1 | Next.js 16 LTS (16.5.x) in place of "Next.js 18", which does not exist | CON-1, SI-01, TBD-07 | Amendment pending |
| D3 | The Content Checker records an Approve or Reject recommendation; the Admin makes the final decision and may publish only after a Checker Approve | CON-6, UI-06, BR-04 | Pending |
| D4 | Users apply to become Tutors; the Admin approves; a Tutor is also a Student | M1-FE-1, Fig 4.3 | Pending |
| D5 | A single currency, USD, stored in integer cents | TBD-03 | Pending |
| D6 | Mockup features outside the SRS are removed. Subscribe is excluded. Complaints are behind a feature flag | Table 1.1, TBD-14 | Pending (Subscribe, Complaints) |
| D8 | Subtitle and AI languages: EN, UR, HI, BN, ZH; interface in English | TBD-06 | Pending |
| D9 | AI provider through a replaceable adapter (recommended: Claude API) | TBD-05 | Pending |
| D10 | Speech-to-text and translation inside the Flask service | TBD-06, CON-4 | Pending |
| D11 | Video storage: Cloudinary; MP4 or WebM, ≤ 500 MB | TBD-04, BR-06 | Pending |
| D13 | Payments in Stripe test mode only; payouts marked manually | TBD-03 | Pending |
| D14 | Hosting: Vercel (web), Render (API and Flask), MongoDB Atlas | TBD-08 | Pending |
| D17 | Dashboards built in Next.js; Streamlit as an optional analytics app | TBD-13 | Pending |
| D18 | Monetization: 5,000 qualified views; 70/30 split; $50 minimum withdrawal. All configurable | TBD-01, BR-15 | Pending |
| D21 | SRS v1.1 documentation corrections (Chapter 6, OE IDs, IT-05, duplicate Fig 4.14 and others) | — | Team drafts; supervisor signs |

When the supervisor rules on an item, update its row with the ruling and the date, and open an issue for any code change it requires.

## 4. Repository protections on GitHub Free

This repository is **private on GitHub Free**. On that plan:

- **Branch protection rules and rulesets are not enforced** for private repositories. They need GitHub Pro, Team or Enterprise, or a public repository.
- As a result, `CODEOWNERS` does not trigger required reviews, and required status checks cannot be enforced.

**What we do instead:**
1. Use the pull-request-only workflow in [CONTRIBUTING.md](../CONTRIBUTING.md).
2. Delete branches automatically after merge; squash-merge only.
3. Run CI on every pull request, and review its result before merging.
4. Optional: GitHub Pro is free for verified students through the GitHub Student Developer Pack. It would unlock protection, but is **not required**.
