// Production: one process serves the built site, the booking API and the back office.
import { existsSync } from "node:fs";
import path from "node:path";
import { createApp, startJobs } from "./app.js";
import { db } from "./db.js";
import { env } from "./env.js";

const refuse = (message) => { console.error(message); process.exit(1); };
const dist = path.resolve("dist");
if (!existsSync(path.join(dist, "index.html"))) refuse("The site has not been built yet. Run: npm run build");

let stopJobs;
try { stopJobs = startJobs(); } catch (error) {
  if (error.code !== "in_use") throw error;
  refuse(`Another copy of the site is already working on ${env.dataDir}. Stop it first: two would write to guests twice.`);
}
const server = createApp({ dist }).listen(env.port, env.host, (error) => {
  if (error) refuse(error.code === "EADDRINUSE" ? `Port ${env.port} is already used by another program. Choose another one with PORT in .env.` : `The site cannot start: ${error.message}`);
  console.log(`The site is running on http://localhost:${env.port}`);
});

/** Asked to stop: finishes the visits, the e-mail and the backup under way, then closes the database. */
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  setTimeout(() => refuse("Stopped before everything was finished: something took more than 15 seconds."), 15000).unref();
  const visits = new Promise((done) => server.close(done));
  server.closeIdleConnections();
  await Promise.all([visits, stopJobs()]);
  db.close();
  console.log("The site has stopped.");
  process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
