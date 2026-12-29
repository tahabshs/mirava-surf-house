// Secrets and hosting options come from the environment (.env in the project root).
import path from "node:path";
try { process.loadEnvFile(); } catch { /* no .env file: use the real environment */ }
const e = process.env;

export const env = {
  port: Number(e.PORT) || 8787,
  host: e.HOST || undefined, // undefined = every address of the machine
  dataDir: path.resolve(e.DATA_DIR || "data"),
  siteUrl: (e.SITE_URL || "").replace(/\/+$/, ""),
  localUrl: `http://localhost:${e.LOCAL_PORT || Number(e.PORT) || 8787}`,
  trustProxy: e.TRUST_PROXY === "1",
  dataKey: e.DATA_KEY || "",
  backupCopyDir: e.BACKUP_COPY_DIR ? path.resolve(e.BACKUP_COPY_DIR) : "",
  backupDays: Math.max(1, Number(e.BACKUP_DAYS) || 14),
  waveKey: e.WAVE_API_KEY || "",
  smtp: e.SMTP_HOST ? { host: e.SMTP_HOST, port: Number(e.SMTP_PORT) || 465, user: e.SMTP_USER, pass: e.SMTP_PASS, from: e.SMTP_FROM || e.SMTP_USER } : null,
};
