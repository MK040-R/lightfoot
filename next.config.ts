import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pg and the Prisma adapter run only on the server (Node runtime).
  serverExternalPackages: ["pg", "@prisma/adapter-pg"],
  poweredByHeader: false,
  experimental: { authInterrupts: true },
};

export default nextConfig;
