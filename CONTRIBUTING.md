# Contributing to Tutorial.com

These are the working rules for the FYP team. Read them before your first pull request.

## 1. Ground rules

- **The SRS V4 Final is the source of truth.**
  - Every feature must trace to an SRS item (`M#-FE-#`, `UC-##`, `BR-##`, `NFR-##` or `API-##`).
  - Anything that isn't in the SRS is a **scope change**. It needs team approval and, where applicable, supervisor approval **before** you implement it. See [docs/GOVERNANCE.md](docs/GOVERNANCE.md).
- **Out of scope:** quizzes, exams, homework, certificates, live classes, mobile apps and non-programming subjects. Don't build them.
- **Mockups are a visual reference.** Where a mockup shows a feature the SRS doesn't include, follow the SRS.
- **Never commit secrets.** See [SECURITY.md](SECURITY.md).

## 2. Branches

| Branch | Purpose | Rules |
|---|---|---|
| `main` | Stable, approved releases (end of each phase) | Changed **only** through a release pull request from `develop`. Tagged `v0.<phase>` |
| `develop` | Integration branch | Changed **only** through pull requests |
| `feature/<area>-<short>` | New work | Branch from `develop` |
| `fix/<short>` | Bug fixes | Branch from `develop` |
| `docs/<short>` | Documentation only | Branch from `develop` |
| `chore/<short>` | Tooling and maintenance | Branch from `develop` |

Use lowercase and hyphens in branch names, e.g. `feature/web-shells`, `feature/api-auth`, `fix/watch-subtitle-overlay`, `docs/srs-v1-1-corrections`.

## 3. Commits

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <summary in imperative mood>
```

**Types:**

| Type | Use for |
|---|---|
| `feat` | A new feature |
| `fix` | A bug fix |
| `docs` | Documentation only |
| `style` | Formatting, no code change |
| `refactor` | Code change that neither fixes a bug nor adds a feature |
| `test` | Adding or changing tests |
| `chore` | Maintenance |
| `ci` | CI configuration |
| `build` | Build system or dependencies |
| `perf` | Performance improvement |

**Scopes:** `web`, `api`, `language`, `auth`, `profile`, `content`, `review`, `watch`, `course`, `asktutor`, `subtitles`, `search`, `dashboard`, `payments`, `monetization`, `admin`, `srs`, `repo`.

**Examples:**
```
feat(auth): add sign-up form validation (M1-FE-1)
fix(watch): keep subtitle overlay in sync after seeking (M7-FE-5)
docs(srs): define IT-05 integration test
```

Keep commits small and focused, and reference the requirement ID where one applies.

## 4. Pull requests

1. Open the pull request against `develop`, using the template.
2. Fill in the summary, the requirement IDs, how you tested it, and screenshots for UI work.
3. Get **one approving review from a teammate**. Don't merge your own pull request without a review.
4. CI must pass.
5. **Squash-merge.** The branch is then deleted automatically.
6. Keep pull requests reasonably small, ideally under about 400 changed lines.

### Review checklist

**Requirements**
- [ ] Meets the acceptance criteria of the referenced SRS requirement(s)
- [ ] No out-of-scope feature introduced
- [ ] Role-based access is enforced on the server, not only hidden in the UI

**Quality**
- [ ] Accessible: labels, keyboard focus, `aria` attributes, colour contrast (NFR-06)
- [ ] Responsive at 360 px and 1440 px
- [ ] Tests added or updated

**Security**
- [ ] No secrets, credentials or personal data in code, logs or fixtures

## 5. Issues

Use the issue templates: **Bug report**, **Task** and **Feature proposal**.

Label issues by module (`M1`–`M11`) and by area (`frontend`, `backend`, `docs`). Use `blocked-sup` when an item is waiting on a supervisor decision.

## 6. Environment

- Copy `.env.example` to `.env` and fill in values locally. Never commit `.env`.
- Run Node.js 24 LTS and Python 3.12.
