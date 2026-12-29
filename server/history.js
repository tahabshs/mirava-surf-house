// Who did what, and when. Lines are only added; the database refuses changes.
import { all, insert, now, run } from "./db.js";

/** `data` holds dates, amounts and reasons. No contact or identity details. */
export const logEvent = (bookingId, action, author, data = {}) => insert("booking_events", { booking_id: bookingId, at: now(), author, action, data });
export const eventsOf = (id) => all("SELECT id, at, author, action, data FROM booking_events WHERE booking_id=? ORDER BY id DESC", id);

/** Everything done in the back office outside a booking: sign-ins, accounts, settings, prices, exports. Kept one year. */
export const logActivity = (author, action, data = {}) => insert("activity", { at: now(), author, action, data });
export const activity = (before = 0) => all("SELECT * FROM activity WHERE (?=0 OR id<?) ORDER BY id DESC LIMIT 100", before, before);
export const purgeActivity = () => run("DELETE FROM activity WHERE at<?", new Date(Date.now() - 366 * 864e5).toISOString());
