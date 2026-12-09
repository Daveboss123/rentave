import assert from "node:assert/strict";
import { test } from "node:test";
import { demoEvidence } from "../src/lib/demo-evidence";
import { demoGuide, initialGuideState } from "../src/lib/demo-guide";
import { demoScenario } from "../src/lib/demo-story";
import { tenantInvitationPath } from "../src/lib/invitation-link";

const origin = "https://rentave.example";
const fragment = `#0x${"1".repeat(64)}`;

test("tenant entry keeps the private key in the fragment of a same-site invitation", () => {
  const path = `/invite/123${fragment}`;
  assert.equal(tenantInvitationPath(` ${origin}${path} `, origin), path);
  for (const invalid of [
    `https://other.example${path}`,
    `${origin}/invite/123`,
    `${origin}/invite/0${fragment}`,
    `${origin}/invite/123?sensitive=not-a-fragment${fragment}`,
    `${origin}/app/leases/123${fragment}`,
    `https://user@rentave.example${path}`,
    path,
  ]) assert.equal(tenantInvitationPath(invalid, origin), null);
});

test("the guide follows the recorded lease transactions in order, from both roles", () => {
  assert.equal(demoGuide.length, 7);
  assert.deepEqual(demoGuide.map(({ role }) => role), ["landlord", "tenant", "tenant", "landlord", "tenant", "landlord", "tenant"]);
  assert.deepEqual(demoGuide.flatMap(({ receipts }) => receipts.map(({ hash }) => hash)), demoEvidence.transactions.slice(1).map(({ hash }) => hash));
});

test("the guided missed payment uses the reserve and the final balances match the recorded settlement", () => {
  const rent = demoScenario.rentBaseUnits;
  const target = demoScenario.reserveBaseUnits;
  assert.equal(initialGuideState.vaultHeld, 0n);
  assert.equal(demoGuide[1].after.vaultHeld, target);
  assert.equal(demoGuide[2].after.vaultHeld, target);
  assert.equal(demoGuide[3].after.vaultHeld, target - rent);
  assert.equal(demoGuide[4].after.vaultHeld, target);
  assert.equal(demoGuide[4].after.landlordReceived, 3n * rent);
  const final = demoGuide.at(-1)!.after;
  assert.equal(final.status, "Closed");
  assert.equal(final.vaultHeld, 0n);
  assert.equal(final.landlordReceived, BigInt(demoEvidence.settlement.landlordTusd8BaseUnits));
  assert.equal(final.tenantReturned, BigInt(demoEvidence.settlement.tenantTusd8BaseUnits));
  assert.ok(final.tenantReturned < target);
});
