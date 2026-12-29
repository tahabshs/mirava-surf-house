// Run on the server: npm run owner <sign-in name> "<full name>"
// Creates an owner account, or gives an existing owner a new temporary password.
import { addPerson, ApiError, resetPassword } from "./accounts.js";
import { get } from "./db.js";

const [login = "", name = ""] = process.argv.slice(2);
const stop = (message) => { console.error(message); process.exit(1); };
if (!login) stop('Usage: npm run owner <sign-in name> "<full name>"\nExample: npm run owner amina "Amina Alaoui"');

const known = get("SELECT * FROM users WHERE login=?", login);
if (known && (known.role !== "OWNER" || !known.active)) stop(`"${login}" exists but is not an active owner. An owner can change that in the back office, under Team.`);
if (!known && !name) stop('Add the full name, for example: npm run owner amina "Amina Alaoui"');

try {
  const password = known ? await resetPassword(known.id, "Server command") : await addPerson({ login, name, role: "OWNER" }, "Server command");
  console.log(`\n  ${known ? "New password for the owner" : "Owner account created for"} ${known?.name || name}\n\n  Sign-in name:       ${login.toLowerCase()}\n  Temporary password: ${password}\n\n  Open /admin on the site and sign in within 48 hours. You will choose your own password there.\n`);
} catch (error) {
  if (!(error instanceof ApiError)) throw error;
  stop({ invalid: "Use at least 3 letters, digits, dots or dashes for the sign-in name, and 2 letters for the full name.", name_used: "Someone already has this full name. Add something to tell them apart." }[error.code] || `This did not work (${error.code}).`);
}
