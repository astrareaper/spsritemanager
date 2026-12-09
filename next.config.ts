import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents is left off on purpose: every page here is per-user
  // and reads the login cookie, so there's nothing to pre-render.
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
