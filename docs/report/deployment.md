# 3. Deployment

## 3.1 Architecture

| Part | Technology | Hosting |
|---|---|---|
| Web app | Next.js 16.5 (App Router, JavaScript), React 19, Tailwind 4 | Render web service (Docker), free plan, Singapore |
| API | Node.js 24, Express 5, Mongoose 9 | Render web service (Docker), free plan, Singapore |
| Language service | Python 3.12, Flask, gunicorn, faster-whisper (`tiny` model) | Render web service (Docker), free plan, Singapore |
| Database | MongoDB | MongoDB Atlas, free tier |
| Video, thumbnail and notes files | Cloudinary (private assets; the API checks access before streaming) | Cloudinary, free plan |
| AI (AskTutor, subtitle translation) | Google Gemini, called only by the API | Google AI |
| Email | SMTP, or an HTTPS relay through Gmail where the host blocks SMTP | Gmail Apps Script relay |
| Demo build | The web app with built-in demo data (no server) | GitHub Pages: https://babar-malik-18.github.io/tutorial-com/ |

Live web app: https://tutorial-com-web.onrender.com

The web app talks to the API only through one adapter (`frontend/src/lib/api`), which selects the real API (`http`) or the demo data (`mock`) at build time. The API calls the language service with a shared service key; the language service is not reachable without it.

## 3.2 How it is deployed

- **One file describes the whole deployment:** `render.yaml` (a Render Blueprint) defines the three services, their Dockerfiles, health checks and settings.
- **Automatic deploys:** each service redeploys when its own folder changes on `develop`. `main` holds approved releases.
- **Settings and secrets** are entered in Render, never committed. They are the database address, the token signing secret, the email, Cloudinary, Gemini and Google keys, and the language-service key. Only `.env.example` files are in the repository.
- **Health checks:** `/api/v1/health` (API), `/health` (language service) and `/` (web app).
- **Local copy:** `docker compose up` at the repository root runs all three services with the same Dockerfiles (web on port 3000, API on 4000, language service on 5001).
- **Step-by-step guide:** `docs/DEPLOY_RENDER.md`.

## 3.3 Security in deployment

- **Sign-in sessions** use httpOnly cookies with a CSRF token. Because the web app and the API are on different sites, the cookies are `SameSite=None; Secure; Partitioned`, and the API returns the CSRF token in a response header.
- **Only the web app's address** may call the API with credentials (CORS).
- **Rate limits** see each visitor's real address behind Render's proxy (`TRUST_PROXY`).
- **Security headers** (Content-Security-Policy, HSTS and others) come from helmet.

## 3.4 Limits of the free plans

| Limit | Effect | Fix |
|---|---|---|
| Services sleep after 15 idle minutes | The first visit takes about a minute | A paid plan (NFR-22) |
| No persistent disk on Render | Files kept on the server would be lost on redeploy | Solved: files are stored in Cloudinary |
| Cloudinary free plan | Videos up to about 100 MB | A paid plan |
| 512 MB memory for the language service | The less accurate `tiny` speech model; long videos may fail | A larger instance |
| Web app and API on different domains | Safari blocks the cookies, so sign-in fails in Safari on the live site | A custom domain for both (for example `app.` and `api.` of one domain) |
| Atlas free tier | No automated backups (NFR-03, NFR-27) | A paid tier, or scheduled `mongodump` exports |
