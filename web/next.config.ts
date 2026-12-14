import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@tutorbridge/api-client", "@tutorbridge/shared"],
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  // Dev logs print Server Function arguments by default, which would put admin passwords and MFA codes in
  // terminal logs (INV: no secrets in logs).
  logging: { serverFunctions: false },
};

export default nextConfig;
