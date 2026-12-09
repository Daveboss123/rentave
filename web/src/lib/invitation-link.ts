export function tenantInvitationPath(value: string, origin: string): string | null {
  try {
    const url = new URL(value.trim());
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.origin !== origin || url.username || url.password || url.search) return null;
    if (!/^\/invite\/[1-9]\d{0,17}$/.test(url.pathname) || !/^#0x[0-9a-fA-F]{64}$/.test(url.hash)) return null;
    // Keep the private invitation key in the URL fragment, not the request path.
    return `${url.pathname}${url.hash}`;
  } catch {
    return null;
  }
}
