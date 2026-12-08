import { createHash } from "node:crypto";

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

export function requireApi(condition: unknown, status: number, code: string, message: string): asserts condition {
  if (!condition) throw new ApiError(status, code, message);
}

export function json(value: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export async function handle(run: () => Promise<Response>): Promise<Response> {
  try { return await run(); }
  catch (error) {
    if (error instanceof ApiError) return json({ error: { code: error.code, message: error.message } }, error.status);
    return json({ error: { code: "UNAVAILABLE", message: "This service is temporarily unavailable. Please retry." } }, 503);
  }
}

export function hashText(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function clientBucket(request: Request, trustedHeader?: string) {
  // Only configure a header that the reverse proxy overwrites. Do not trust arbitrary X-Forwarded-For.
  const source = trustedHeader ? request.headers.get(trustedHeader)?.split(",")[0].trim() : null;
  return hashText(source?.slice(0, 128) || "untrusted-client").slice(0, 32);
}

export function checkOrigin(request: Request, allowed: string, required = false) {
  const origin = request.headers.get("origin");
  requireApi(origin === allowed || (!required && !origin && request.headers.get("sec-fetch-site") !== "cross-site"),
    403, "BAD_ORIGIN", "This request must come from the Rent Vault app.");
}

export async function readJson(request: Request, maxBytes = 32_768): Promise<unknown> {
  requireApi(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json",
    415, "BAD_CONTENT_TYPE", "Use a JSON request.");
  const claimed = request.headers.get("content-length");
  requireApi(!claimed || (/^\d+$/.test(claimed) && Number(claimed) <= maxBytes),
    413, "PAYLOAD_TOO_LARGE", "This request is too large.");
  requireApi(request.body, 400, "BAD_JSON", "A JSON body is required.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let payload = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ApiError(413, "PAYLOAD_TOO_LARGE", "This request is too large.");
      }
      payload += decoder.decode(value, { stream: true });
    }
    return JSON.parse(payload + decoder.decode()) as unknown;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "BAD_JSON", "The JSON body is not valid.");
  } finally { reader.releaseLock(); }
}
