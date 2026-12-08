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
        <WalletProvider>
          <SessionProvider>
            <SiteHeader />
            <main>{children}</main>
            <SiteFooter />
          </SessionProvider>
        </WalletProvider>
      </body>
    </html>
  );
}
