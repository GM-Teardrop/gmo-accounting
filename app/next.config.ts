import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produce a self-contained .next/standalone/ folder with a minimal
  // node_modules/ and a server.js entry point — everything the portable
  // Windows distributable needs to run with just Node.
  output: "standalone",
};

export default nextConfig;
