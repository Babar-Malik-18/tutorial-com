import mongoose from "mongoose";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

const config = loadConfig();
await mongoose.connect(config.MONGODB_URI);
const app = createApp({ config });
const server = app.listen(config.PORT, () => console.log(`API listening on :${config.PORT}`));

const stop = () => server.close(() => mongoose.disconnect().then(() => process.exit(0)));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
