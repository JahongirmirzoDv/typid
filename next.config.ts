import type { NextConfig } from "next";

// Typid is a fully static site: `next build` writes plain files to `out/`.
// Cache Components and Partial Prefetching are not supported with a static
// export (see node_modules/next/dist/docs/app/guides/static-exports.md), so
// they stay off.
const nextConfig: NextConfig = {
  output: "export",
  // /learn -> /learn/index.html, which every static host serves without rewrites.
  trailingSlash: true,
  images: { unoptimized: true },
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
