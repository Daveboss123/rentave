import { existsSync, readFileSync, writeFileSync } from "node:fs";

const contracts = [
  ["leaseVaultAbi", "LeaseVault"],
  ["leaseVaultForwarderAbi", "ERC2771Forwarder"],
];
const output = new URL("../packages/aevum/src/lease-abis.ts", import.meta.url);
const sections = ["// Generated from Shanghai build artifacts by tools/export-abis.mjs. Do not edit."];

for (const [name, contract] of contracts) {
  const artifact = new URL(`../contracts/out/${contract}.sol/${contract}.json`, import.meta.url);
  const { abi } = JSON.parse(readFileSync(artifact, "utf8"));
  if (!Array.isArray(abi) || abi.length === 0) throw new Error(`Missing ABI for ${contract}`);
  const lines = abi.map((entry) => `  ${JSON.stringify(entry)},`);
  sections.push(`export const ${name} = [\n${lines.join("\n")}\n] as const;`);
}

const generated = sections.join("\n\n") + "\n";
if (process.argv.includes("--check")) {
  const committed = existsSync(output) ? readFileSync(output, "utf8").replaceAll("\r\n", "\n") : "";
  if (committed !== generated) {
    throw new Error("Contract ABIs are stale. Run `node tools/export-abis.mjs` after `forge build`.");
  }
} else {
  writeFileSync(output, generated);
}
