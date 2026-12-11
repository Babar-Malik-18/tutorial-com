import mongoose from "mongoose";
import { loadConfig } from "../src/config.js";
import { seedDemoUsers } from "../src/seed.js";

const config = loadConfig();
await mongoose.connect(config.MONGODB_URI);
console.log(`Seeded ${await seedDemoUsers(config.NODE_ENV)} demo accounts (development only).`);
await mongoose.disconnect();
