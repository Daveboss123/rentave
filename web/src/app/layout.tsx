import type { Metadata } from "next";
import "./globals.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SessionProvider } from "@/lib/session";
import { WalletProvider } from "@/lib/wallet";

export const metadata: Metadata = {
  title: { default: "Rent Vault", template: "%s · Rent Vault" },
  description: "Rent and a refundable reserve, held to the same rules as the tenancy agreement.",
  metadataBase: new URL(process.env.APP_ORIGIN ?? "http://localhost:3000"),
  openGraph: { title: "Rent Vault", description: "Rent and a refundable reserve, held to the same rules as the tenancy agreement.", type: "website" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <link rel="preload" href="/fonts/fraunces.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/instrument-sans.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/ibm-plex-mono-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <a className="skip-link" href="#main">Skip to content</a>
        <WalletProvider>
          <SessionProvider>
            <SiteHeader />
            <main id="main">{children}</main>
            <SiteFooter />
          </SessionProvider>
        </WalletProvider>
      </body>
    </html>
  );
}
