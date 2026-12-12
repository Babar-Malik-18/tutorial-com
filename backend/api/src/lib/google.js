import { ApiError } from "./errors.js";

/**
 * Sign in with Google (OpenID Connect, authorization code flow with PKCE). The web app sends the visitor to Google and
 * receives the one-time code on its own page (/google-callback); it then hands the code and its PKCE verifier to the API,
 * which exchanges them here with the client secret. The callback lands on the web app, not the API, because session cookies
 * for a cross-site API are partitioned by the page's site: cookies set on an API page would be invisible to the web app.
 * Enabled only when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set. Routes call profileFromCode() only, so tests use a fake.
 */
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const failed = () => new ApiError(400, "GOOGLE_FAILED", "Google sign-in did not complete. Please try again.");

export function createGoogleAuth(config, { fetch: send = (...args) => fetch(...args) } = {}) {
  const clientId = config.GOOGLE_CLIENT_ID;
  const enabled = Boolean(clientId && config.GOOGLE_CLIENT_SECRET);
  const redirectUri = new URL("/google-callback", config.WEB_ORIGIN).toString();

  async function profileFromCode(code, verifier) {
    let tokens;
    try {
      const res = await send("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, code_verifier: verifier, client_id: clientId, client_secret: config.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri, grant_type: "authorization_code" }),
        signal: AbortSignal.timeout(10_000),
      });
      tokens = await res.json().catch(() => ({}));
      if (!res.ok || typeof tokens.id_token !== "string") throw failed();
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw failed();
    }
    // The ID token came straight from Google's token endpoint over TLS, in exchange for this server's client secret, so its
    // claims can be read without checking the signature (OpenID Connect Core 3.1.3.7). The claims are still checked.
    let claims;
    try {
      claims = JSON.parse(Buffer.from(tokens.id_token.split(".")[1], "base64url").toString("utf8"));
    } catch {
      throw failed();
    }
    if (!ISSUERS.includes(claims.iss) || claims.aud !== clientId || !(claims.exp * 1000 > Date.now()) || !claims.sub) throw failed();
    if (!claims.email || claims.email_verified !== true) throw new ApiError(400, "GOOGLE_EMAIL_UNVERIFIED", "Your Google account's email address is not verified, so it can't be used to sign in.");
    return { googleId: String(claims.sub), email: String(claims.email).toLowerCase(), name: String(claims.name || claims.email.split("@")[0]).slice(0, 100) };
  }

  return { enabled, clientId: enabled ? clientId : null, redirectUri, profileFromCode };
}
