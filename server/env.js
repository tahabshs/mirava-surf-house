// Secrets and hosting options come from the environment (.env in the project root).
import { randomBytes } from "node:crypto";
import path from "node:path";
try { process.loadEnvFile(); } catch { /* no .env file: use the real environment */ }
const e = process.env;

export const env = {
  port: Number(e.PORT) || 8787,
  dataDir: path.resolve(e.DATA_DIR || "data"),
  siteUrl: (e.SITE_URL || "").replace(/\/+$/, ""),
  trustProxy: e.TRUST_PROXY === "1",
  adminPassword: e.ADMIN_PASSWORD || "",
  waveKey: e.WAVE_API_KEY || "",
  smtp: e.SMTP_HOST ? { host: e.SMTP_HOST, port: Number(e.SMTP_PORT) || 465, user: e.SMTP_USER, pass: e.SMTP_PASS, from: e.SMTP_FROM || e.SMTP_USER } : null,
  cmi: e.CMI_CLIENT_ID && e.CMI_STORE_KEY
    ? { clientId: e.CMI_CLIENT_ID, storeKey: e.CMI_STORE_KEY, gateway: e.CMI_GATEWAY || "https://testpayment.cmi.co.ma/fim/est3Dgate" }
    : null,
};
if (!env.adminPassword) {
  env.adminPassword = randomBytes(6).toString("base64url");
  console.log(`\n  Back office password for this run: ${env.adminPassword}\n  Set ADMIN_PASSWORD in .env to choose your own.\n`);
}
