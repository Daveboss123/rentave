import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDuration, formatNaira, formatTusd8, formatTusd8Input, parseTusd8 } from "../src/lib/format";

test("naira examples show whole naira with a local currency symbol", () => {
  assert.equal(formatNaira(400_000n), "₦400,000");
  assert.equal(formatNaira(1_200_000n), "₦1,200,000");
});

test("short test periods and normal lease windows display without fractional days", () => {
  assert.equal(formatDuration(30), "30 seconds");
  assert.equal(formatDuration(120), "2 minutes");
  assert.equal(formatDuration(90), "1 minute 30 seconds");
  assert.equal(formatDuration(14 * 86_400), "14 days");
});

test("tUSD8 labels retain the exact base-unit amount without a dollar sign", () => {
  assert.equal(formatTusd8("80000"), "0.08 tUSD8");
  assert.equal(formatTusd8(0n), "0.00 tUSD8");
  assert.equal(formatTusd8(1n), "0.000001 tUSD8");
  assert.equal(formatTusd8(90_071_992_547_409_931n), "90,071,992,547.409931 tUSD8");
});

test("editable token amounts round-trip at full precision and reject naira input", () => {
  for (const amount of [1n, 250_000n, 100_001n, 1_234_567_890n]) {
    assert.equal(parseTusd8(formatTusd8Input(amount)), amount);
  }
  assert.throws(() => parseTusd8("₦400,000"), /tUSD8/);
});
