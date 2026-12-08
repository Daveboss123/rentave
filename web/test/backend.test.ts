import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { canonicalJson, termsDigest } from "../src/lib/canonical";
import { amountMatches, expectedPayment, isForwardedFunction, isKnownPublicAddress, isPaymentFunction } from "../src/lib/relay-policy";
import { LocalStore } from "../src/server/local-store";
import type { CachedEvent } from "../src/server/store";

test("canonical JSON sorts keys and keeps exact decimal strings", () => {
  assert.equal(canonicalJson({ rent: "100000", b: 2, a: 1 }), '{"a":1,"b":2,"rent":"100000"}');
  assert.equal(canonicalJson({ z: [true, null, "é"] }), '{"z":[true,null,"é"]}');
  assert.notEqual(termsDigest(canonicalJson({ rent: "100000" })), termsDigest(canonicalJson({ rent: "100001" })));
  assert.throws(() => canonicalJson({ bad: "\ud800" }), /Invalid Unicode/);
});

test("relay allowlist accepts only lease actions", () => {
  for (const name of ["acceptLease", "payRent", "topUpReserve"]) assert.equal(isPaymentFunction(name), true);
  for (const name of ["createLease", "finalizeSilent", "releaseIfLandlordSilent"]) assert.equal(isForwardedFunction(name), true);
  for (const name of ["transfer", "collect", "execute", "approve", "setPayout"]) {
    assert.equal(isPaymentFunction(name), false);
    assert.equal(isForwardedFunction(name), false);
  }
  assert.equal(isKnownPublicAddress("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"), true);
  assert.equal(isKnownPublicAddress("0xEC9C81cE7148B128F4A14338A78e71867cc9B2e1"), false);
});

test("payment amounts come from live lease state", () => {
  const lease = { rent: 100_000n, reserveTarget: 200_000n, reserveHeld: 50_000n };
  assert.equal(expectedPayment("acceptLease", lease), 300_000n);
  assert.equal(expectedPayment("payRent", lease), 100_000n);
  assert.equal(expectedPayment("topUpReserve", lease), 150_000n);
  assert.equal(amountMatches("acceptLease", lease, 300_000n), true);
  assert.equal(amountMatches("acceptLease", lease, 299_999n), false);
  assert.equal(amountMatches("payRent", lease, 100_000n), true);
  assert.equal(amountMatches("payRent", lease, 100_001n), false);
  assert.equal(amountMatches("topUpReserve", lease, 1n), true);
  assert.equal(amountMatches("topUpReserve", lease, 150_000n), true);
  assert.equal(amountMatches("topUpReserve", lease, 150_001n), false);
  assert.equal(amountMatches("topUpReserve", lease, 0n), false);
});

test("shared-store limits are atomic and expire", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rent-vault-store-"));
  try {
    let now = 1_000;
    const store = new LocalStore(join(dir, "state.json"), () => now);
    const bucket = { key: "ip", units: 1, maximum: 2, ttlMs: 1_000 };
    assert.equal(await store.reserve([bucket]), true);
    assert.equal(await store.reserve([bucket]), true);
    assert.equal(await store.reserve([bucket]), false);
    assert.equal(await store.reserve([{ ...bucket, key: "other" }]), true);
    now += 1_001;
    assert.equal(await store.reserve([bucket]), true);
    assert.equal(await store.acquire("lock", "a", 500), true);
    assert.equal(await store.acquire("lock", "b", 500), false);
    await store.release("lock", "b");
    assert.equal(await store.acquire("lock", "b", 500), false);
    await store.release("lock", "a");
    assert.equal(await store.acquire("lock", "b", 500), true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("event cache tracks only open settlement windows", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rent-vault-events-"));
  try {
    const store = new LocalStore(join(dir, "state.json"));
    const event = (leaseId: string, name: string, logIndex: number): CachedEvent => ({
      txHash: `0x${"1".repeat(64)}`, logIndex, block: "10", leaseId, name, args: { leaseId },
    });
    await store.sync([event("1", "MoveOutStarted", 0), event("2", "DeductionsDisputed", 1)], 10n);
    assert.deepEqual(await store.pending(10), ["1", "2"]);
    await store.sync([event("1", "SettlementFinalized", 2)], 11n);
    assert.deepEqual(await store.pending(10), ["2"]);
    const feed = await store.events(["1"], 10);
    assert.equal(feed[0].name, "SettlementFinalized");
    assert.equal((await store.lastBlock()), 11n);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
