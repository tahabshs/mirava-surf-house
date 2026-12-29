// The guest's choices in the booking pages, before anything is sent.
import test from "node:test";
import assert from "node:assert/strict";
import { reader, withParty } from "../src/booking/plan.js";
import { addDays, eachNight, todayHere } from "../shared/stay.js";

const day = (n) => addDays(todayHere(), n);
const beds = (left) => ({ rooms: [{ id: 1, nights: Object.fromEntries(eachNight(day(0), day(100)).map((d, i) => [d, [left(i), 200]])) }] });
const table = beds((i) => (i === 20 ? 2 : 6)); // on one night only two beds are left
const plan = { arrival: day(18), departure: day(23), guests: 2, profile: "international", roomId: 1, days: { [day(19)]: { 4: 2, 7: 1 } } };

test("dates stay when another number of guests still fits, and go when it does not", () => {
  const smaller = withParty(table, plan, { guests: 1 });
  assert.deepEqual([smaller.arrival, smaller.departure, smaller.guests], [day(18), day(23), 1]);
  assert.deepEqual(smaller.days, { [day(19)]: { 4: 1, 7: 1 } }); // nobody pays an activity for a guest who no longer comes
  const larger = withParty(table, plan, { guests: 3 });
  assert.deepEqual([larger.arrival, larger.departure, larger.guests], ["", "", 3]);
  assert.equal(withParty(table, { ...plan, arrival: day(30), departure: "" }, { guests: 6 }).arrival, day(30));
  assert.equal(withParty(table, { ...plan, departure: day(20), profile: "moroccan" }, { profile: "international" }).arrival, ""); // two nights are too few for this profile
});

test("the calendar offers no stay longer than the house can take online", () => {
  const read = reader(beds(() => 6), plan);
  assert.equal(read.canLeave(day(1), day(61)), true);
  assert.equal(read.canLeave(day(1), day(62)), false);
});
