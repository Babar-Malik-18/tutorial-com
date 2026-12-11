// Starts the API on an in-memory MongoDB with the demo accounts, for browser end-to-end tests. Never for production.
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { seedDemoUsers } from "../src/seed.js";

const mongod = await MongoMemoryServer.create();
await mongoose.connect(mongod.getUri());
const config = loadConfig({ NODE_ENV: "test", DEV_MAILBOX: "true", JWT_SECRET: "e2e-only-secret-".repeat(3), WEB_ORIGIN: process.env.WEB_ORIGIN ?? "http://localhost:3100", PORT: process.env.PORT ?? "4000", UPLOAD_DIR: mkdtempSync(path.join(os.tmpdir(), "tcom-e2e-uploads-")) });
await seedDemoUsers("test");
const server = createApp({ config }).listen(config.PORT, () => console.log(`E2E API listening on :${config.PORT}`));
const stop = () => server.close(() => mongoose.disconnect().then(() => mongod.stop()).then(() => process.exit(0)));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
