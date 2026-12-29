// Production: one process serves the built site, the booking API and the back office.
import path from "node:path";
import { createApp, startJobs } from "./app.js";
import { env } from "./env.js";

createApp({ dist: path.resolve("dist") }).listen(env.port, () => console.log(`The site is running on http://localhost:${env.port}`));
startJobs();
