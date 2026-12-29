// Who may do what. Every back-office route names one of these permissions.
//   desk      reservations, calendar, check-in and check-out, guests' messages, writing down a payment
//   money     refunds, corrections, amounts above the total, keeping an old price, cancelling a paid stay
//   identity  identity details of any guest (the desk sees them only for guests arriving or staying)
//   house     rooms, prices, codes, activities, events, photos
//   reports   accounting exports
//   settings  settings, texts, calendar links, sent e-mails
//   owner     accounts, activity, backups, opening to real bookings
const DESK = ["desk"];
const ADMIN = [...DESK, "money", "identity", "house", "reports", "settings"];
export const ROLES = { OWNER: [...ADMIN, "owner"], ADMIN, STAFF: DESK };
export const can = (user, permission) => Boolean(ROLES[user?.role]?.includes(permission));
