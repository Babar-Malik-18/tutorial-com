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

   Some secrets need no input:
   - `JWT_SECRET` is generated.
   - `LANGUAGE_SERVICE_KEY` is generated once and shared by the api and language services.
   - `WEB_PROXY_KEY` is generated once and shared by the api and web services.
   - `NEXT_PUBLIC_API_BASE_URL` is `/api/v1` and `API_ORIGIN` is `https://tutorial-com-api.onrender.com` (set in render.yaml; change `API_ORIGIN` if the API's address differs).
3. Apply the Blueprint. The first build takes about 10 minutes.
4. The frontend relays to the API at `API_ORIGIN`. If the real addresses differ from the ones you entered, correct `WEB_ORIGIN`, `LANGUAGE_SERVICE_URL` and `API_ORIGIN`, then use **Manual Deploy** on `tutorial-com-web`.
5. Open the web address and sign in. The demo accounts already exist if the API uses the same Atlas database as local development.

## How the split hosting works
The frontend and the API are two Render services on two different sites. The browser only talks to the frontend: it calls the frontend's own `/api/v1`, which relays each request to the API (`frontend/src/lib/apiRelay.js`). So:
- **Cookies** are first-party on the frontend's address and use `SameSite=Lax` (`COOKIE_SAMESITE=lax`). Every browser keeps them, Safari included.
- **Settings on tutorial-com-web:** `NEXT_PUBLIC_API_BASE_URL=/api/v1` (used at build time) and `API_ORIGIN` = the API's address without `/api/v1`.
- **Visitor addresses:** the relay sends the visitor's address with `WEB_PROXY_KEY`, which Render generates on the API and shares with the frontend. The API accepts a forwarded address only with that key, so its rate limits still see each visitor.
- **Uploads and video** stream through the relay; nothing is held in memory and there is no 30-second cut.

`TRUST_PROXY=1` makes the API see the frontend's real address behind Render's proxy; the relay takes the visitor's address the same way (the last `X-Forwarded-For` entry).

## Limits of the free plan
- **Uploaded files.** Free services have no persistent disk, so files kept on the API's disk are lost on every redeploy or restart.
  - **Fix (free): Cloudinary.** On tutorial-com-api, set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` (Cloudinary console → Settings → API Keys), then redeploy.
  - Files are then stored on Cloudinary as private assets, and the API still checks access before streaming them. The logs say `File storage: Cloudinary (private assets).`
  - The free plan accepts videos up to about 100 MB, so render.yaml sets `UPLOAD_MAX_BYTES=104857600`.
  - Files uploaded before the switch stay on the old disk, so re-upload them.
- **Sleeping services.** A free service sleeps after 15 idle minutes, and the first visit then takes about a minute. Automatic subtitles may also wait for the language service to wake.
- **Memory.** The language service has 512 MB, so it uses the `tiny` speech model. It is less accurate than `base`, and long videos may still fail.
- **Browser support.** Chrome, Edge, Firefox and Safari all sign in, through the `/api/v1` relay (verified on the live site with Chromium, Firefox and WebKit, 19 Dec 2026).
- **Relay traffic.** Uploads and video pass through the frontend service as well as the API, so both free instances carry them.
