// Transpile workspace package setup from Aevum Starter Kit, PQA Labs (MIT).
import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@aevum-kit/aevum"],
  devIndicators: false,
};

export default config;
