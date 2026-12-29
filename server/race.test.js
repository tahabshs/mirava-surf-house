// Several copies of the server, as separate programs on one database, all fighting for the same beds.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { day, guest } from "./test-setup.js";

const STAYS = 8, RIVALS = 5;
const range = (i) => ({ arrival: day(30 + i * 6), departure: day(34 + i * 6) });

if (process.env.RIVAL) {
  process.env.DATA_DIR = process.env.RIVAL; // the shared folder, not the private one from test-setup
  const { byId, createBooking } = await import("./bookings.js");
  const { changeStay, confirmBooking, planChange } = await import("./lifecycle.js");
  const attempts = {
    ask: (i) => createBooking({ ...range(i), guests: 6, roomId: 1, ...guest }),
    confirm: (i, ids) => confirmBooking(byId(ids.late[i]), "Rival"),
    move: (i, ids) => { const b = byId(ids.moving[i]); return changeStay(b, { ...range(i), expected: planChange(b, range(i)).row.total }, "Rival"); },
  };
  process.on("message", (ids) => {
    const out = { won: 0, refused: 0, other: [] };
    for (let i = 0; i < STAYS; i++) try { attempts[process.env.JOB](i, ids); out.won++; } catch (e) { if (e.code === "unavailable" || e.code === "not_active") out.refused++; else out.other.push(e.message); }
    process.send(out, () => process.exit(0));
  });
  process.send("ready");
} else {
  test("requests, late confirmations and moved stays, all at once: each night is sold to one party", async () => {
    const { all, run } = await import("./db.js");
    const { createBooking } = await import("./bookings.js");
    const { confirmBooking } = await import("./lifecycle.js");
    const party = (x) => createBooking({ guests: 6, roomId: 1, ...guest, ...x }).id;
    const late = Array.from({ length: STAYS }, (_, i) => { const id = party(range(i)); run("UPDATE bookings SET hold_until='2020-01-01' WHERE id=?", id); return id; });
    const moving = Array.from({ length: STAYS }, (_, i) => { const id = party({ arrival: day(200 + i * 5), departure: day(204 + i * 5) }); confirmBooking({ id }, "Test"); return id; });
    const jobs = Array.from({ length: RIVALS }, (_, i) => ["ask", "confirm", "move", "ask", "confirm"][i]);
    const rivals = jobs.map((JOB) => fork(fileURLToPath(import.meta.url), { env: { ...process.env, RIVAL: process.env.DATA_DIR, JOB, NODE_TEST_CONTEXT: "" }, execArgv: ["--disable-warning=ExperimentalWarning"], silent: true }));
    const next = (p) => new Promise((resolve, reject) => { p.once("message", resolve); p.once("error", reject); p.once("exit", (c) => c && reject(new Error("A rival stopped with code " + c))); });
    await Promise.all(rivals.map(next));
    const results = await Promise.all(rivals.map((p) => { const done = next(p); p.send({ late, moving }); return done; }));
    assert.deepEqual(results.flatMap((r) => r.other), []);
    assert.equal(results.reduce((n, r) => n + r.won + r.refused, 0), STAYS * RIVALS);
    const holders = Array.from({ length: STAYS }, (_, i) => all("SELECT SUM(units) n FROM occupied WHERE source='booking' AND room_id=1 AND start<? AND end>?", range(i).departure, range(i).arrival)[0].n);
    assert.deepEqual(holders, Array(STAYS).fill(6));
    assert.equal(results.reduce((n, r) => n + r.won, 0), STAYS); // exactly one winner for each stay
  });
}
