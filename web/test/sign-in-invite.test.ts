import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { invitationPath, keyFromInvitationLink, keyFromLeaseFragment } from "../src/lib/invite-backup";
import { newInviteKey } from "../src/lib/terms";
import { sameWalletAddress } from "../src/lib/wallet-address";
import { issueChallenge, sessionWallet, verifyChallenge } from "../src/server/auth";
import { readConfig } from "../src/server/config";
import { LocalStore } from "../src/server/local-store";

test("a lowercase wallet address still matches the verified, checksummed cookie session", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rentave-session-"));
  try {
    const origin = "https://rentave.example";
    const context = { config: readConfig({ APP_ORIGIN: origin, NODE_ENV: "test" }), controls: new LocalStore(join(dir, "state.json")) };
    const account = privateKeyToAccount(generatePrivateKey());
    const address = account.address.toLowerCase();
    const response = await issueChallenge(new Request(`${origin}/api/auth/nonce?address=${address}`), context);
    const challenge = await response.json();
    assert.equal(challenge.origin, origin);
    assert.match(challenge.message, /^rentave\.example wants you to sign in with your Ethereum account:/);
    assert.match(challenge.message, /\nURI: https:\/\/rentave\.example\n/);
    assert.match(challenge.message, /\nChain ID: 44005\n/);
    assert.match(challenge.message, /This does not send a payment\./);
    const signature = await account.signMessage({ message: challenge.message });
    const verified = await verifyChallenge(new Request(`${origin}/api/auth/verify`, {
      method: "POST", headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ challengeId: challenge.challengeId, signature }),
    }), context);
    const cookie = verified.headers.get("set-cookie");
    assert.ok(cookie?.startsWith("__Host-rentave="));
    const sessionRequest = new Request(`${origin}/api/auth/session`, { headers: { cookie: cookie!.split(";")[0] } });
    const confirmedAddress = await sessionWallet(sessionRequest, context);
    assert.equal(confirmedAddress, account.address);
    assert.equal(sameWalletAddress(confirmedAddress, address), true);
    assert.equal(sameWalletAddress(confirmedAddress, newInviteKey().address), false);
    assert.equal(sameWalletAddress(null, undefined), false);
    assert.equal(await sessionWallet(new Request(`${origin}/api/auth/session`), context), null);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("an existing invitation is restored only for its own lease and on-chain signer", () => {
  const invite = newInviteKey();
  const other = newInviteKey();
  const scope = { leaseId: "6", landlord: newInviteKey().address, inviteSigner: invite.address };
  const link = `https://rentave.example${invitationPath(scope.leaseId, invite.key)}`;
  const roomFragment = `#lease=${scope.leaseId}&key=${invite.key}`;
  assert.ok(keyFromInvitationLink(link, scope) === invite.key);
  assert.ok(keyFromLeaseFragment(roomFragment, scope) === invite.key);
  assert.ok(keyFromInvitationLink(`https://rentave.example/app/leases/new${roomFragment}`, scope) === invite.key);
  assert.equal(keyFromInvitationLink(link.replace("/invite/6", "/invite/7"), scope), null);
  assert.equal(keyFromInvitationLink(link.replace(invite.key, other.key), scope), null);
  assert.equal(keyFromLeaseFragment(roomFragment.replace("lease=6", "lease=7"), scope), null);
  assert.equal(keyFromInvitationLink(`https://rentave.example/app/leases/6`, scope), null);
});
