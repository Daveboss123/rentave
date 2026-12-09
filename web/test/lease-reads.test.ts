import assert from "node:assert/strict";
import { test } from "node:test";
import { leaseEndAt, rentSchedule } from "../src/lib/lease-schedule";
import { activityRange } from "../src/server/events";

const schedule = { status: 1, start: 1000, period: 120, numPeriods: 4, grace: 30 };

test("due dates use the vault schedule and retain paid, covered and grace states", () => {
  const view = rentSchedule(schedule, 1240n, 1n, 2n);
  assert.deepEqual(view.map(({ due }) => due), [1000n, 1120n, 1240n, 1360n]);
  assert.deepEqual(view.map(({ state }) => state), ["paid", "covered", "due", "upcoming"]);
  assert.equal(rentSchedule(schedule, 1269n, 1n, 2n)[2].state, "due");
  assert.equal(rentSchedule(schedule, 1270n, 1n, 2n)[2].state, "overdue");
  assert.equal(leaseEndAt(schedule), 1480n);
  assert.equal(rentSchedule({ ...schedule, numPeriods: 36 }, 1000n)[35].due, 5200n);
});

test("proposed and cancelled leases have no due or end timestamp", () => {
  for (const status of [0, 5]) {
    const lease = { ...schedule, status };
    assert.equal(leaseEndAt(lease), 0n);
    assert.ok(rentSchedule(lease, 99999n).every(({ state, due }) => state === "upcoming" && due === 0n));
  }
});

test("recent activity is bounded and reports when older on-chain entries may be missing", () => {
  assert.deepEqual(activityRange(100n, null, 4000n, true), { from: 2201n, partial: true });
  assert.deepEqual(activityRange(100n, 3900n, 4000n, true), { from: 3901n, partial: false });
  assert.deepEqual(activityRange(100n, 500n, 4000n, false), { from: 501n, partial: false });
  assert.deepEqual(activityRange(100n, null, 101n, true), { from: 100n, partial: false });
});
