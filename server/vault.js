// Identity details are stored encrypted. The key never enters the database, so a copied database or backup does not reveal them.
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { env } from "./env.js";

const keys = {};
/** DATA_KEY from the environment, or else a file made on first use next to the database. */
function mainKey() {
  let text = env.dataKey;
  if (!text) {
    const file = path.join(env.dataDir, "data.key");
    try { writeFileSync(file, randomBytes(32).toString("base64"), { flag: "wx", mode: 0o600 }); } catch (error) { if (error.code !== "EEXIST") throw error; }
    text = readFileSync(file, "utf8").trim();
  }
  const key = Buffer.from(text, "base64");
  if (key.length !== 32) throw new Error("DATA_KEY must be 32 random bytes written in base64");
  return key;
}
const keyFor = (use) => (keys[use] ||= Buffer.from(hkdfSync("sha256", mainKey(), "", `mirava ${use}`, 32)));

/** `owner` ties the text to its booking: moved to another one, it can no longer be read. */
export function seal(value, owner) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor("identity"), iv).setAAD(Buffer.from(String(owner)));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), body].map((x) => (typeof x === "string" ? x : x.toString("base64url"))).join(".");
}
/** Returns null when the text was changed or the key is not the one that wrote it. */
export function unseal(text, owner) {
  try {
    const [version, ...parts] = String(text).split(".");
    if (version !== "v1") return null;
    const [iv, tag, body] = parts.map((x) => Buffer.from(x, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", keyFor("identity"), iv, { authTagLength: 16 }).setAAD(Buffer.from(String(owner))).setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8"));
  } catch { return null; }
}

/** Recognises the same visitor again without storing the address itself. */
export const disguise = (address) => createHmac("sha256", keyFor("address")).update(String(address)).digest("base64url").slice(0, 22);
