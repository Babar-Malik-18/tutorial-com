# Deploying Tutorial.com on Render (free plan)

`render.yaml` at the repository root is a Render Blueprint. It creates three free web services, all in the Singapore region:

| Service | Folder | Address after deploy |
|---|---|---|
| `tutorial-com-web` | `frontend/` | `https://tutorial-com-web.onrender.com` |
| `tutorial-com-api` | `backend/api/` | `https://tutorial-com-api.onrender.com` |
| `tutorial-com-language` | `backend/language/` | `https://tutorial-com-language.onrender.com` |

If a name is taken, Render adds a suffix. Use the real addresses in the steps below.

## Before you start
1. **MongoDB Atlas.** Under Network Access, allow `0.0.0.0/0`, because free Render services have no fixed IP address. A strong database password and a database user limited to this one database keep this safe.
2. **Brevo.** Keep the SMTP login and key ready. The API refuses to start in production without email.

## Steps
1. In Render, choose **New → Blueprint**, connect GitHub, select `tutorial-com` and the branch `develop`.
2. Render asks for each value marked `sync: false`. Paste them into the Render dashboard only, never into the repository or a chat.

   | Variable | Service | Value |
   |---|---|---|
   | `MONGODB_URI` | api | your Atlas connection string |
   | `WEB_ORIGIN` | api | `https://tutorial-com-web.onrender.com` |
   | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | api | from Brevo (`smtp-relay.brevo.com`) |
   | `GEMINI_API_KEY` | api | your Gemini key (AskTutor and translation) |
   | `LANGUAGE_SERVICE_URL` | api | `https://tutorial-com-language.onrender.com` |
   | `NEXT_PUBLIC_API_BASE_URL` | web | `https://tutorial-com-api.onrender.com/api/v1` |

   Some secrets need no input:
   - `JWT_SECRET` is generated.
   - `LANGUAGE_SERVICE_KEY` is generated once and shared by the api and language services.
3. Apply the Blueprint. The first build takes about 10 minutes.
4. The frontend's API address is fixed when the frontend is built. If the real addresses differ from the ones you entered, correct `WEB_ORIGIN`, `LANGUAGE_SERVICE_URL` and `NEXT_PUBLIC_API_BASE_URL`, then use **Manual Deploy** on `tutorial-com-web`.
5. Open the web address and sign in. The demo accounts already exist if the API uses the same Atlas database as local development.

## How the split hosting works
The frontend and the API are on two different sites, so the API runs with `COOKIE_SAMESITE=none`. This changes three things:
- **Cookies:** sign-in cookies are `SameSite=None; Secure; Partitioned`, so the browser sends them to the API from the frontend's pages.
- **Security token:** the API repeats the CSRF token in an `X-CSRF-Token` response header, because the frontend cannot read the API's cookies. The frontend keeps it in the browser's storage and sends it back.
- **Allowed sites:** only the `WEB_ORIGIN` address (and any `CORS_ORIGINS`) may call the API with credentials.

`TRUST_PROXY=1` makes the rate limits see each visitor's real address behind Render's proxy.

## Limits of the free plan
- **Uploaded files.** Free services have no persistent disk, so files kept on the API's disk are lost on every redeploy or restart.
  - **Fix (free): Cloudinary.** On tutorial-com-api, set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` (Cloudinary console → Settings → API Keys), then redeploy.
  - Files are then stored on Cloudinary as private assets, and the API still checks access before streaming them. The logs say `File storage: Cloudinary (private assets).`
  - The free plan accepts videos up to about 100 MB, so render.yaml sets `UPLOAD_MAX_BYTES=104857600`.
  - Files uploaded before the switch stay on the old disk, so re-upload them.
- **Sleeping services.** A free service sleeps after 15 idle minutes, and the first visit then takes about a minute. Automatic subtitles may also wait for the language service to wake.
- **Memory.** The language service has 512 MB, so it uses the `tiny` speech model. It is less accurate than `base`, and long videos may still fail.
- **Browser support.** Safari blocks cookies from other sites, so signing in there needs the frontend and the API on one site. A custom domain fixes this: for example `app.example.com` and `api.example.com`, with `COOKIE_SAMESITE=lax`. Chrome, Edge and Firefox work as configured.
