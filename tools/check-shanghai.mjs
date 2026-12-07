#!/usr/bin/env node
// Opcode scanner from Aevum Starter Kit, PQA Labs (MIT).
// Fails if any contract compiled from contracts/src uses an opcode Aevum (Shanghai EVM) doesn't have.
// Usage: node tools/check-shanghai.mjs [contracts/out]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const CANCUN_ONLY = { 0x49: "BLOBHASH", 0x4a: "BLOBBASEFEE", 0x5c: "TLOAD", 0x5d: "TSTORE", 0x5e: "MCOPY" };
const outDir = process.argv[2] ?? "contracts/out";
const deployedSources = new Set([
  "src/LeaseVault.sol",
  "lib/openzeppelin-contracts/contracts/metatx/ERC2771Forwarder.sol",
]);

function* artifacts(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* artifacts(p);
    else if (name.endsWith(".json")) yield p;
  }
}

// Walk real instructions, skipping PUSH data and the trailing CBOR metadata.
function findBad(hex) {
  const code = Buffer.from(hex.replace(/^0x/, ""), "hex");
  if (code.length === 0) return [];
  const metaLen = code.length >= 2 ? code.readUInt16BE(code.length - 2) + 2 : 0;
  const end = metaLen < code.length ? code.length - metaLen : code.length;
  const bad = [];
  for (let i = 0; i < end; i++) {
    const op = code[i];
    if (CANCUN_ONLY[op]) bad.push(`${CANCUN_ONLY[op]} at byte ${i}`);
    if (op >= 0x60 && op <= 0x7f) i += op - 0x5f;
  }
  return bad;
}

let checked = 0;
let failed = 0;
const scanned = new Set();
for (const file of artifacts(outDir)) {
  const a = JSON.parse(readFileSync(file, "utf8"));
  const source = (Object.keys(a.metadata?.settings?.compilationTarget ?? {})[0] ?? "").replaceAll("\\", "/");
  if (!deployedSources.has(source)) continue;
  for (const [kind, hex] of [["runtime", a.deployedBytecode?.object], ["creation", a.bytecode?.object]]) {
    if (!hex || hex === "0x") continue;
    scanned.add(`${source}:${kind}`);
    checked++;
    const bad = findBad(hex);
    if (bad.length) {
      failed++;
      console.error(`✗ ${source} (${kind}): ${bad.join(", ")}`);
    }
  }
}
for (const source of deployedSources) {
  for (const kind of ["runtime", "creation"]) {
    if (!scanned.has(`${source}:${kind}`)) {
      console.error(`Missing ${kind} bytecode for ${source} in ${outDir}. Run \`forge build\` first.`);
      process.exit(1);
    }
  }
}
if (failed) {
  console.error("\nThese opcodes don't exist on Aevum. Set evm_version = \"shanghai\" in foundry.toml.");
  process.exit(1);
}
console.log(`✓ ${checked} bytecode blobs checked: Shanghai-safe.`);
