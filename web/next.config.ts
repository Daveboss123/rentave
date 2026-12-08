// Transpile workspace package setup from Aevum Starter Kit, PQA Labs (MIT).
import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@aevum-kit/aevum"],
  devIndicators: false,
  async redirects() {
    // Old project URLs kept working when the product and project were renamed.
    const legacyHosts = ["rent-vault-psi.vercel.app", "rent-vault-dave-a75b.vercel.app", "rent-vault-git-main-dave-a75b.vercel.app"];
    return legacyHosts.map((host) => ({
      source: "/:path*",
      has: [{ type: "host" as const, value: host }],
      destination: "https://rentave-app.vercel.app/:path*",
      permanent: true,
    }));
  },
};

export default config;
