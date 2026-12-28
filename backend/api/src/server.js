import mongoose from "mongoose";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createMailer } from "./lib/mailer.js";

const config = loadConfig();
await mongoose.connect(config.MONGODB_URI);
const mailer = createMailer(config);
if (!mailer.delivers && config.NODE_ENV === "production") {
  console.error("Email is required in production (MAIL_RELAY_URL and MAIL_RELAY_SECRET, or SMTP_HOST and MAIL_FROM): without it nobody can verify an account or reset a password.");
  process.exit(1);
}
if (!mailer.delivers) console.warn(config.DEV_MAILBOX ? "Email not configured: emails are kept in the loopback-only development mailbox." : "Email not configured: no email is sent and no development mailbox is exposed (set DEV_MAILBOX=true for local development).");
const app = createApp({ config, mailer });
if (mailer.delivers) console.log(config.MAIL_RELAY_URL ? "Email: Gmail relay over HTTPS." : "Email: SMTP.");
console.log(config.CLOUDINARY_CLOUD_NAME ? "File storage: Cloudinary (private assets)." : "File storage: this server's disk (on free hosting, files are lost on restart).");
const server = app.listen(config.PORT, () => console.log(`API listening on :${config.PORT}`));
if (config.LANGUAGE_SERVICE_URL) {
  await app.locals.subtitleWorker.recover(); // jobs cut off by a restart are marked failed; queued ones continue
  app.locals.subtitleWorker.kickPublished(); // published content without subtitles gets them from its speech
} else console.warn("LANGUAGE_SERVICE_URL not set: automatic subtitles from the audio are not available.");
await app.locals.preparation.resume(); // submissions whose subtitles were being made when the server stopped
app.locals.captions.kick(); // automatic captions for published content that is missing a language
app.locals.cleanup.start(); // removed content whose appeals are over is deleted for good

const stop = () => server.close(() => mongoose.disconnect().then(() => process.exit(0)));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
