// Run on the server: npm run backup
import { backupStatus, makeBackup } from "./backup.js";

try {
  const file = await makeBackup();
  const { size, photos, secondPlace, copyProblem } = backupStatus();
  console.log(`\n  Backup made and opened again to check it:\n  ${file}\n  ${(size / 2 ** 20).toFixed(1)} MB, ${photos} photo(s)`);
  console.log(!secondPlace ? "\n  It is on the same disk as the site. Set BACKUP_COPY_DIR, or copy it somewhere else.\n" : copyProblem ? "\n  The copy in BACKUP_COPY_DIR FAILED. See the message above.\n" : "  Also copied to BACKUP_COPY_DIR, and compared.\n");
  console.log("  The key that opens identity details (DATA_KEY or data.key) is not in it. Keep that key in another safe place.\n");
  process.exit(secondPlace && copyProblem ? 1 : 0);
} catch (error) {
  console.error("\n  No backup was made:", error.message, "\n");
  process.exit(1);
}
