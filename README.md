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

| Phase | Status |
|---|---|
| **Phase 0: Readiness** (repository, governance, DevOps baseline) | ✅ In place |
| **Phase 1: Frontend foundation** (Next.js app, design system, role shells, Student flow on mock data) | 🚧 In progress on `develop` |
| Phase 2: Frontend implementation | — |
| Phase 3: Frontend verification | — |
| Phase 4: Backend foundation | — |
| Phase 5: Feature integration | — |
| Phase 6: Testing and QA | — |
| Phase 7: Deployment and documentation | — |

**There is no application code yet.** The repository holds:
- the approved SRS/SDS
- static design mockups
- project governance and contribution documents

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
├── Frontend Mockups/        # static design mockups (visual reference only)
├── docs/GOVERNANCE.md       # requirements vs decisions vs assumptions
├── .github/                 # templates, CODEOWNERS, Dependabot, CI
├── .env.example             # placeholder environment variables (no real values)
├── CONTRIBUTING.md
└── SECURITY.md
```

**Planned additions:**
- `apps/web`: Next.js frontend (Phase 1 foundation in place).
- `apps/api`: Express API, starting in Phase 4.
- `services/language`: Flask service, starting in Phase 4.
- Reorganising the existing documents and mockups into `docs/` and `design/` is proposed. It will happen only with approval.

---

## Development

1. **Prerequisites:** Git, Node.js 24 LTS and Python 3.12 (Python from Phase 4). Frontend setup and commands are in [apps/web/README.md](apps/web/README.md).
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
