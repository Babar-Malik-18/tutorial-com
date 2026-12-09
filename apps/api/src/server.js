import mongoose from "mongoose";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createMailer } from "./lib/mailer.js";

const config = loadConfig();
await mongoose.connect(config.MONGODB_URI);
const mailer = createMailer(config);
if (!mailer.delivers) console.warn(config.NODE_ENV === "production" ? "WARNING: SMTP is not configured, so no verification or reset emails are sent." : "SMTP not configured: emails are kept in the development mailbox only.");
const app = createApp({ config, mailer });
const server = app.listen(config.PORT, () => console.log(`API listening on :${config.PORT}`));

const stop = () => server.close(() => mongoose.disconnect().then(() => process.exit(0)));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
