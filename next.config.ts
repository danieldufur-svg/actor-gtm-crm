import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  experimental: {
    // Call recordings upload through a server action. Vercel caps a request at 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
  // PGlite loads its WASM from disk; keep it out of the server bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
