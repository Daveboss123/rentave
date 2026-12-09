import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Address, Hex } from "viem";
import { EVIDENCE_RETENTION_MS, evidenceDigest, type EvidenceRecord } from "../src/lib/evidence";
import { readConfig } from "../src/server/config";
import { requireDeductionEvidence, stageEvidence, viewEvidence, type EvidenceAnchor, type EvidenceContext } from "../src/server/evidence";
import { ApiError, hashText } from "../src/server/http";
import { LocalStore } from "../src/server/local-store";

const origin = "https://rentave.example";
const landlord: Address = `0x${"a".repeat(40)}`;
const tenant: Address = `0x${"b".repeat(40)}`;
const outsider: Address = `0x${"c".repeat(40)}`;
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO/a2s8AAAAASUVORK5CYII=";
const proof = {
  draft: { kind: "deductions", items: [{ label: "Test repair", amountBaseUnits: "80000", note: "Synthetic example" }], note: "Sample only" },
  files: [{ name: "fixture.png", type: "image/png", data: png }],
};
const matchesError = (status: number, code: string) => (error: unknown) => error instanceof ApiError && error.status === status && error.code === code;

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "rentave-evidence-"));
  const controls = new LocalStore(join(dir, "store.json"));
  const config = readConfig({ APP_ORIGIN: origin, NODE_ENV: "test" });
  const accounts = { landlord, tenant, outsider };
  const tokens = { landlord: "a".repeat(64), tenant: "b".repeat(64), outsider: "c".repeat(64) };
  for (const kind of ["landlord", "tenant", "outsider"] as const) {
    await controls.set(`auth:session:${hashText(tokens[kind])}`, { address: accounts[kind], expiresAt: Date.now() + 60_000 }, 60_000);
  }
  const lease = { landlord, tenant, status: 2, reserveHeld: 200_000n };
  const anchors: EvidenceAnchor[] = [];
  const context: EvidenceContext = { config, controls, readLease: async () => lease, readAnchors: async () => anchors };
  const request = (actor: keyof typeof tokens | null, query = "", body?: unknown, sendingOrigin = origin) => new Request(`${origin}/api/leases/12/evidence${query}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(actor ? { cookie: `__Host-rentave=${tokens[actor]}` } : {}), ...(body === undefined ? {} : { "content-type": "application/json", origin: sendingOrigin }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { context, request, anchors, lease, controls, close: () => rm(dir, { recursive: true, force: true }) };
}

test("staged evidence becomes visible to both lease parties only after its exact hash and amount are recorded", async () => {
  const f = await fixture();
  try {
    const saved = await stageEvidence(f.request("landlord", "", proof), 12n, f.context);
    assert.equal(saved.status, 201);
    const { hash, expiresAt } = await saved.json() as { hash: Hex; expiresAt: number };
    assert.deepEqual(await (await viewEvidence(f.request("tenant"), 12n, f.context)).json(), { records: [] });
    await assert.rejects(viewEvidence(f.request("tenant", "?kind=deductions&file=0"), 12n, f.context), matchesError(404, "EVIDENCE_NOT_FOUND"));
    await assert.rejects(requireDeductionEvidence(f.context, 12n, landlord, hash, 80_001n), matchesError(422, "EVIDENCE_REQUIRED"));
    await requireDeductionEvidence(f.context, 12n, landlord, hash, 80_000n);

    f.anchors.push({ kind: "deductions", hash, amount: 80_000n });
    f.lease.status = 4;
    const list = await viewEvidence(f.request("tenant"), 12n, f.context);
    const { records } = await list.json() as { records: EvidenceRecord[] };
    assert.equal(list.headers.get("cache-control"), "no-store");
    assert.equal(records.length, 1);
    assert.equal(records[0].expiresAt, expiresAt);
    assert.ok(records[0].manifest);
    assert.equal(evidenceDigest(records[0].manifest), hash);
    assert.equal(records[0].manifest.files[0].sha256, `0x${createHash("sha256").update(Buffer.from(png, "base64")).digest("hex")}`);
    const record = await viewEvidence(f.request("landlord", "?kind=deductions&manifest=1"), 12n, f.context);
    assert.match(record.headers.get("content-disposition") ?? "", /^attachment;/);
    assert.equal(evidenceDigest(await record.json()), hash);
    const file = await viewEvidence(f.request("tenant", "?kind=deductions&file=0"), 12n, f.context);
    assert.equal(file.headers.get("x-content-type-options"), "nosniff");
    assert.equal(file.headers.get("content-type"), "application/octet-stream");
    assert.equal(Buffer.from(await file.arrayBuffer()).toString("base64"), png);
    await assert.rejects(viewEvidence(f.request("outsider", "?kind=deductions&file=0"), 12n, f.context), matchesError(403, "NOT_PARTY"));
    await assert.rejects(viewEvidence(f.request(null, "?kind=deductions&file=0"), 12n, f.context), matchesError(401, "SIGN_IN_REQUIRED"));
    await assert.rejects(viewEvidence(f.request("tenant", "?kind=deductions&file=0"), 13n, f.context), matchesError(404, "EVIDENCE_NOT_FOUND"));
    await assert.rejects(viewEvidence(f.request("tenant", "?kind=deductions&file=0"), 12n, f.context, expiresAt), matchesError(404, "EVIDENCE_NOT_FOUND"));
    await f.controls.set(`evidence:files:12:${hash}`, [Buffer.from("changed bytes").toString("base64")], EVIDENCE_RETENTION_MS);
    await assert.rejects(viewEvidence(f.request("tenant", "?kind=deductions&file=0"), 12n, f.context), matchesError(409, "FILE_MISMATCH"));
  } finally { await f.close(); }
});

test("the upload rejects a wrong wallet, wrong origin, oversized deductions and a falsely labelled attachment", async () => {
  const f = await fixture();
  try {
    await assert.rejects(stageEvidence(f.request("tenant", "", proof), 12n, f.context), matchesError(403, "WRONG_EVIDENCE_ROLE"));
    await assert.rejects(stageEvidence(f.request("landlord", "", proof, "https://foreign.example"), 12n, f.context), matchesError(403, "BAD_ORIGIN"));
    const tooMuch = { ...proof, draft: { ...proof.draft, items: [{ ...proof.draft.items[0], amountBaseUnits: "200001" }] } };
    await assert.rejects(stageEvidence(f.request("landlord", "", tooMuch), 12n, f.context), matchesError(422, "BAD_EVIDENCE_AMOUNT"));
    const wrongType = { ...proof, files: [{ ...proof.files[0], type: "application/pdf" }] };
    await assert.rejects(stageEvidence(f.request("landlord", "", wrongType), 12n, f.context), matchesError(422, "BAD_FILE"));
  } finally { await f.close(); }
});
