import Link from "next/link";

export function BrandLogo({ href = "/", wordmark = false }: { href?: string; wordmark?: boolean }) {
  return (
    <Link className={`brand-logo${wordmark ? " brand-logo-wordmark" : ""}`} href={href} aria-label={href === "/app" ? "Rentave workspace" : "Rentave home"}>
      {wordmark ? (
        <img src="/brand/rentave-wordmark.png" alt="Rentave" width="400" height="121" loading="lazy" />
      ) : (
        <img src="/brand/rentave-lockup.png" alt="Rentave" width="432" height="140" />
      )}
    </Link>
  );
}
