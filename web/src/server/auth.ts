import { randomBytes } from "node:crypto";
import { getAddress, recoverMessageAddress, type Address } from "viem";
import { createSiweMessage } from "viem/siwe";
import { z } from "zod";
import { checkOrigin, clientBucket, hashText, json, readJson, requireApi } from "./http";
import { address, signature, validate } from "./shape";
import type { Services } from "./services";

const CHALLENGE_MS = 5 * 60_000;
const SESSION_MS = 8 * 60 * 60_000;
type Context = Pick<Services, "controls" | "config">;
type Challenge = { address: Address; message: string; expiresAt: number };
type Session = { address: Address; expiresAt: number };
const verifyInput = z.strictObject({ challengeId: z.string().regex(/^[0-9a-f]{32}$/), signature });
const challengeKey = (id: string) => `auth:challenge:${hashText(id)}`;
const sessionKey = (token: string) => `auth:session:${hashText(token)}`;

function cookieName(context: Context) { return context.config.secureCookies ? "__Host-rentave" : "rentave-dev"; }
function cookieValue(request: Request, context: Context) {
  const prefix = `${cookieName(context)}=`;
  const cookies = request.headers.get("cookie")?.split(";").map((item) => item.trim()).filter((item) => item.startsWith(prefix));
  const token = cookies?.length === 1 ? cookies[0].slice(prefix.length) : "";
  return /^[0-9a-f]{64}$/.test(token) ? token : null;
}
function cookie(context: Context, token: string, maxAge: number) {
  return `${cookieName(context)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${context.config.secureCookies ? "; Secure" : ""}`;
}

async function authLimit(context: Context, request: Request, kind: string, now: number) {
  const accepted = await context.controls.reserve([{ key: `auth:${kind}:${clientBucket(request, context.config.trustedHeader)}:${Math.floor(now / 60_000)}`,
    units: 1, maximum: 20, ttlMs: 120_000 }]);
  requireApi(accepted, 429, "RATE_LIMITED", "Please wait a minute before trying again.");
}

export async function issueChallenge(request: Request, context: Context, now = Date.now()) {
  checkOrigin(request, context.config.origin);
  await authLimit(context, request, "issue", now);
  const wallet = validate(address, new URL(request.url).searchParams.get("address"));
  const challengeId = randomBytes(16).toString("hex");
  const expiresAt = now + CHALLENGE_MS;
  const message = createSiweMessage({ address: wallet, chainId: context.config.chain.id, domain: new URL(context.config.origin).host,
    uri: context.config.origin, version: "1", nonce: challengeId, issuedAt: new Date(now), expirationTime: new Date(expiresAt),
    statement: "Sign in to Rentave. This does not send a payment." });
  await context.controls.set(challengeKey(challengeId), { address: wallet, message, expiresAt } satisfies Challenge, CHALLENGE_MS);
  return json({ challengeId, message, expiresAt, origin: context.config.origin });
}

export async function verifyChallenge(request: Request, context: Context, now = Date.now()) {
  checkOrigin(request, context.config.origin, true);
  await authLimit(context, request, "verify", now);
  const input = validate(verifyInput, await readJson(request, 2_048));
  const key = challengeKey(input.challengeId);
  const challenge = await context.controls.get<Challenge>(key);
  requireApi(challenge && challenge.expiresAt > now, 401, "CHALLENGE_EXPIRED", "Ask for a new sign-in message.");
  const signer = await recoverMessageAddress({ message: challenge.message, signature: input.signature }).catch(() => null);
  requireApi(signer && getAddress(signer) === challenge.address, 401, "WRONG_SIGNER", "Use the wallet that requested this sign-in.");
  const consumed = await context.controls.take<Challenge>(key);
  requireApi(consumed?.message === challenge.message, 401, "CHALLENGE_EXPIRED", "That sign-in message has already been used.");
  const old = cookieValue(request, context);
  if (old) await context.controls.take(sessionKey(old));
  const token = randomBytes(32).toString("hex");
  const session = { address: challenge.address, expiresAt: now + SESSION_MS };
  await context.controls.set(sessionKey(token), session, SESSION_MS);
  return json(session, 200, { "Set-Cookie": cookie(context, token, SESSION_MS / 1000) });
}

export async function sessionWallet(request: Request, context: Context, now = Date.now()) {
  const token = cookieValue(request, context);
  const session = token ? await context.controls.get<Session>(sessionKey(token)) : null;
  return session && session.expiresAt > now ? session.address : null;
}

export async function endSession(request: Request, context: Context) {
  checkOrigin(request, context.config.origin, true);
  const token = cookieValue(request, context);
  if (token) await context.controls.take(sessionKey(token));
  return json({ address: null }, 200, { "Set-Cookie": cookie(context, "", 0) });
}
