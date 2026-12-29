// Who did what to a booking, and when. Lines are only added; the database refuses changes.
import { all, insert, now } from "./db.js";

/** `data` holds dates, amounts and reasons. No contact or identity details. */
export const logEvent = (bookingId, action, author, data = {}) => insert("booking_events", { booking_id: bookingId, at: now(), author, action, data });
export const eventsOf = (id) => all("SELECT id, at, author, action, data FROM booking_events WHERE booking_id=? ORDER BY id DESC", id);
