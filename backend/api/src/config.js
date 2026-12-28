import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/tutorial-com"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  // Address of the web app. Email links start with it, so it may include a path (a sub-folder deployment).
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  // Further browser origins allowed to call the API, comma-separated (e.g. a second copy of the frontend).
  CORS_ORIGINS: z.string().default("").transform((list) => list.split(",").map((s) => s.trim()).filter(Boolean)).pipe(z.array(z.string().url())),
  // "none" when the frontend is on a different site from the API (two onrender.com services are different sites):
  // session cookies are then sent cross-site, which browsers allow only with Secure (HTTPS).
  COOKIE_SAMESITE: z.enum(["lax", "none"]).default("lax"),
  // Reverse proxies in front of the API (1 on Render), so rate limits see each visitor's own address.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  // Shared with the web app's /api/v1 proxy. Only a request carrying it may name the visitor's address (X-Forwarded-For).
  WEB_PROXY_KEY: z.string().min(32, "WEB_PROXY_KEY must be at least 32 characters").optional(),
  // Email (D12). Leave SMTP_HOST unset to use the in-memory development mailer; nothing is then sent.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  // Email over HTTPS (D12): a Google Apps Script web app that sends from the owner's Gmail (docs/email-relay). Used instead of SMTP
  // when set, because free hosting (Render) blocks outgoing SMTP ports. The secret must match the one in the script.
  MAIL_RELAY_URL: z.string().url().refine((u) => u.startsWith("https://"), "MAIL_RELAY_URL must use https").optional(),
  MAIL_RELAY_SECRET: z.string().min(24, "MAIL_RELAY_SECRET must be at least 24 characters").optional(),
  // Sign in with Google (OpenID Connect). Both are set in Google Cloud Console; the redirect URI is WEB_ORIGIN/google-callback.
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  // Video and subtitle storage (SI-06, D11 working assumptions: MP4 or WebM, at most 100 MB, the Cloudinary free-plan video limit, and 60 minutes).
  UPLOAD_DIR: z.string().min(1).default("uploads"),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(100 * 1024 * 1024),
  VIDEO_MAX_SECONDS: z.coerce.number().int().positive().default(3600),
  // Cloudinary (D11). Set all three to keep files on Cloudinary as private assets instead of on this server's disk.
  CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
  CLOUDINARY_API_KEY: z.string().min(1).optional(),
  CLOUDINARY_API_SECRET: z.string().min(1).optional(),
  CLOUDINARY_FOLDER: z.string().regex(/^[a-z0-9_-]+$/i, "CLOUDINARY_FOLDER may use letters, digits, - and _ only").default("tutorial-com"),
  // AskTutor (M6, D9). Gemini is used when GEMINI_API_KEY is set, else Claude when ANTHROPIC_API_KEY is set; with neither, AskTutor says it is not set up.
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"), // answers gemini-2.5-flash requests since 1 Dec 2026
  // Asked in this order when that model is overloaded or no longer offered. Comma-separated, or "none".
  GEMINI_FALLBACK_MODELS: z
    .string()
    .default("gemini-3.1-flash-lite,gemini-2.5-flash-lite")
    .transform((v) => v.split(",").map((m) => m.trim()).filter((m) => m && m !== "none")),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().min(1).default("claude-opus-5-5"),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
  AI_MAX_TOKENS: z.coerce.number().int().positive().default(2048),
  ASKTUTOR_PER_MINUTE: z.coerce.number().int().positive().default(10),
  ASKTUTOR_PER_DAY: z.coerce.number().int().positive().default(100),
  TRANSLATE_PER_DAY: z.coerce.number().int().positive().default(20),
  TRANSLATE_CUES_PER_DAY: z.coerce.number().int().positive().default(3000),
  // Automatic captions share the AI quota with AskTutor: calls per day for the whole platform (0 = make none), and new ones per viewer.
  CAPTION_CALLS_PER_DAY: z.coerce.number().int().min(0).default(150),
  CAPTIONS_PER_USER_PER_DAY: z.coerce.number().int().positive().default(12),
  // Language service (CON-4, D10, M7-FE-4): the Flask app in backend/language that turns speech into subtitles. Unset = not available.
  LANGUAGE_SERVICE_URL: z.string().url().optional(),
  LANGUAGE_SERVICE_KEY: z.string().min(16, "LANGUAGE_SERVICE_KEY must be at least 16 characters").optional(),
  GENERATE_PER_DAY: z.coerce.number().int().positive().default(10),
  // Explicit opt-in for the development mailbox (see app.js). Off by default and refused in production.
  DEV_MAILBOX: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
}).refine((v) => !v.SMTP_HOST || v.MAIL_FROM, { path: ["MAIL_FROM"], message: "MAIL_FROM is required when SMTP_HOST is set" })
  .refine((v) => !(v.DEV_MAILBOX && v.NODE_ENV === "production"), { path: ["DEV_MAILBOX"], message: "DEV_MAILBOX must not be enabled in production" })
  .refine((v) => !v.SMTP_USER === !v.SMTP_PASS, { path: ["SMTP_USER"], message: "SMTP_USER and SMTP_PASS must be set together" })
  .refine((v) => !v.GOOGLE_CLIENT_ID === !v.GOOGLE_CLIENT_SECRET, { path: ["GOOGLE_CLIENT_SECRET"], message: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together" })
  .refine((v) => !v.MAIL_RELAY_URL === !v.MAIL_RELAY_SECRET, { path: ["MAIL_RELAY_SECRET"], message: "MAIL_RELAY_URL and MAIL_RELAY_SECRET must be set together" })
  .refine((v) => [v.CLOUDINARY_CLOUD_NAME, v.CLOUDINARY_API_KEY, v.CLOUDINARY_API_SECRET].filter(Boolean).length % 3 === 0, { path: ["CLOUDINARY_CLOUD_NAME"], message: "Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET together" })
  .refine((v) => !v.LANGUAGE_SERVICE_URL || v.LANGUAGE_SERVICE_KEY, { path: ["LANGUAGE_SERVICE_KEY"], message: "LANGUAGE_SERVICE_KEY is required when LANGUAGE_SERVICE_URL is set" });

/** Validates the environment once at startup, so a bad deployment fails fast (M11). */
export function loadConfig(env = process.env) {
  // A blank line such as GOOGLE_CLIENT_ID= in .env means "not set", the same as leaving it out.
  const parsed = schema.safeParse(Object.fromEntries(Object.entries(env).filter(([, value]) => value !== "")));
  if (!parsed.success) throw new Error(`Invalid configuration: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  return Object.freeze(parsed.data);
}
