# Tutorial.com

**Tutorial.com is a web-based educational platform for recorded programming courses.** It helps students find verified, relevant programming videos.

It adds:
- **AskTutor AI**: an AI assistant that explains concepts using the context of the video being watched.
- **Smart subtitles**: select a word or phrase in a subtitle and ask for an explanation.
- **Multilingual subtitles**.

Content goes through a review workflow before it is published. Tutors can earn from their content.

This is a Final Year Project for the BS Software Engineering programme at Air University, Islamabad.

| | |
|---|---|
| **Supervisor** | Sir Sharif Hussain |
| **Source of truth** | [`Tutorial.com_SRS_SDS_Completed V4 Final.pdf`](Tutorial.com_SRS_SDS_Completed%20V4%20Final.pdf) (exported from the `.docx` of the same name) |


## Team Members

- **Babar Malik** — GitHub: [Babar-Malik-18](https://github.com/Babar-Malik-18)
- **Syed M. Ahmed Zaidi**
- **Ahmad Abdullah Khan**

---

## Project status

| Area | Status |
|---|---|
| Frontend (all four role areas) | ✅ Built |
| Backend: auth, profile, content and review, catalogue, enrolment and progress, engagement, notifications, dashboards | ✅ Built on MongoDB Atlas |
| AskTutor AI (M6), subtitle translation and automatic subtitles from audio (M7) | ✅ Built (Gemini, Flask + faster-whisper) |
| Real email (verification, reset, email change) | ✅ Brevo SMTP |
| Payments and Tutor withdrawals (M10) | 🚧 Sandbox screens only; Stripe test mode pending |
| Hosting (M11) | ✅ Live on Render (free plan) and GitHub Pages |

Detailed progress: [docs/DEV_STATUS.md](docs/DEV_STATUS.md).

## Run it

**Live platform (real backend, database and AI):** https://tutorial-com-web.onrender.com (free hosting: the first visit after a quiet spell takes about a minute)

**Online demo (sample data in your browser, no backend):** https://babar-malik-18.github.io/tutorial-com/

**Hosting on Render:** deployed from `render.yaml`; setup and limits in [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md).

**Full platform on your machine (frontend, API, language service):**
1. Install Docker Desktop.
2. Create `backend/api/.env` from `backend/api/.env.example` and `backend/language/.env` from `backend/language/.env.example`. At minimum, set `MONGODB_URI`, `JWT_SECRET` and the same `LANGUAGE_SERVICE_KEY` in both files.
3. Run `docker compose up -d --build` at the repository root.
4. Open **http://localhost:3000**. Use `localhost`, not `127.0.0.1`: the API only accepts the address in `WEB_ORIGIN`.

**Demo account** (works on the live platform and the online demo):

| Role | Email | Password |
|---|---|---|
| Student | `student@demo.tutorial.com` | `Demo#Pass123` |

**Tutor, Content Checker or Admin access** (for supervisors and evaluators): email **babarmalik247.1@gmail.com**.

**How the public demo is protected:**
- **No staff logins are published.** Tutor, Checker and Admin accounts are given out personally, so visitors can't upload, remove or publish content.
- **The demo Student account is locked:** its password, email and profile can't be changed, it can't be deleted, and no reset emails are sent for it.
- **New accounts can't upload straight away.** Anyone can sign up (with email verification), but a new Tutor must be approved by the Admin first.
- **Everything goes through review:** content is published only after a Content Checker recommends it and the Admin approves.
- **Rate limits** apply to sign-in attempts, email codes, AskTutor, translation and automatic subtitles.

---

## Scope (from SRS V4 Final)

**In scope.** The platform has four roles:
- **Student**
- **Tutor** (a Tutor is also a Student)
- **Content Checker**
- **Administrator**

The SRS defines 11 modules:

| Module | Name |
|---|---|
| M1 | Authentication and access |
| M2 | Profile |
| M3 | Content upload and review workflow |
| M4 | Video watching and interaction |
| M5 | Course enrolment and **progress tracking** |
| M6 | AskTutor AI |
| M7 | Multilingual subtitles |
| M8 | Search and recommendations |
| M9 | Dashboards and notifications |
| M10 | Payments and monetization |
| M11 | Deployment and operations |

**Out of scope** (SRS Table 1.1):
- quizzes, exams, homework and certificates
- live classes and real-time streaming
- native mobile apps
- subjects other than programming
- an AI virtual teacher

Changing scope needs team approval and, where applicable, supervisor approval. See [docs/GOVERNANCE.md](docs/GOVERNANCE.md).

---

## Planned technology stack

These are working technical decisions. Where the SRS needs amending, supervisor confirmation is pending, as tracked in [docs/GOVERNANCE.md](docs/GOVERNANCE.md).

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 LTS (App Router), React 19, JavaScript (SRS TE-01), Tailwind CSS 4 |
| Backend | Node.js 24 LTS, Express 5 |
| Database | MongoDB Atlas with Mongoose |
| Language service | Python 3.12 + Flask (translation and subtitles; SRS CON-4) |
| Analytics (optional) | Streamlit, Pandas, Plotly |
| Testing | Vitest, React Testing Library, Supertest, Playwright, pytest |
| CI | GitHub Actions |

> The SRS names "Next.js 18", which is not a published release. Next.js 16 (the LTS line) is used instead, and a documentation amendment is pending supervisor approval.

---

## Repository layout

```
.
├── Tutorial.com_SRS_SDS_Completed V4 Final.docx   # approved SRS/SDS (editable source)
├── Tutorial.com_SRS_SDS_Completed V4 Final.pdf    # approved SRS/SDS (published copy)
├── frontend/                # Next.js 16 web app (all screens, all four roles)
├── backend/
│   ├── api/                 # Express 5 REST API (/api/v1), MongoDB Atlas via Mongoose
│   └── language/            # Flask language service: speech-to-text subtitles (faster-whisper)
├── docker-compose.yml       # runs frontend + api + language together
├── Frontend Mockups/        # static design mockups (visual reference only)
├── docs/                    # DEV_STATUS, GOVERNANCE, OpenAPI contract (docs/api/openapi.yaml)
├── .github/                 # templates, CODEOWNERS, Dependabot, CI, Pages demo
├── CONTRIBUTING.md
└── SECURITY.md
```

---

## Development

1. **Prerequisites:** Git, Node.js 24 LTS, Python 3.12 and Docker. Setup per part: [frontend/README.md](frontend/README.md), [backend/language/README.md](backend/language/README.md); the API reads its settings from `backend/api/.env` (see `.env.example`).
2. **Getting started:**
   ```bash
   git clone https://github.com/Babar-Malik-18/tutorial-com.git
   cd tutorial-com
   git switch develop
   git switch -c feature/<area>-<short-description>
   ```
3. **Workflow:** read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. It covers the branch model, commit convention and review rules.
4. **Secrets:** never commit `.env` files or credentials. Copy `.env.example` to `.env` locally. See [SECURITY.md](SECURITY.md).

---

## Licence

This is an academic project, and all rights are reserved by the project team. It is not licensed for redistribution.
