import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Plain HTML, CSS and JavaScript in out/, so it can be served from S3
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
