import { NextResponse, type NextRequest } from "next/server";

// The project and its Vercel project were renamed from Rent Vault to Rentave.
// Old project hostnames still resolve to this deployment, so send them to the
// canonical host. `next.config.ts` redirects with a `host` condition are not
// applied to prerendered routes on Vercel; Proxy runs for every page request.
const LEGACY_HOSTS = new Set([
  "rent-vault-psi.vercel.app",
  "rent-vault-dave-a75b.vercel.app",
  "rent-vault-git-main-dave-a75b.vercel.app",
]);
const CANONICAL_HOST = "rentave-app.vercel.app";

export function proxy(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0].toLowerCase();
  if (host && LEGACY_HOSTS.has(host)) {
    const target = new URL(request.nextUrl.pathname + request.nextUrl.search, `https://${CANONICAL_HOST}`);
    return NextResponse.redirect(target, 308);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|fonts/).*)"],
};
