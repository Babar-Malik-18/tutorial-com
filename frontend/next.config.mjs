import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// STATIC_EXPORT=true builds a static site into out/ (the GitHub Pages demo, mock mode only: there is no server).
const staticExport = process.env.STATIC_EXPORT === "true";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(basePath && { basePath }),
  // "route.relay.js" is the server-side /api/v1 relay (lib/apiRelay.js); the static export has no server, so it skips it.
  pageExtensions: staticExport ? ["js", "jsx"] : ["js", "jsx", "relay.js"],
  // Next does not support Cache Components in a static export yet; the app uses no Cache Components-only APIs.
  cacheComponents: !staticExport,
  partialPrefetching: !staticExport,
  ...(staticExport && { output: "export", trailingSlash: true, images: { unoptimized: true } }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Fallback for `next build --webpack` / `next dev --webpack` on machines where
  // the native SWC/Turbopack binaries cannot load (see README, Troubleshooting):
  // run the same Tailwind loader first in Next's own .css loader chains.
  webpack(config) {
    for (const rule of config.module.rules) {
      for (const entry of rule?.oneOf ?? []) {
        const handlesCss = entry.test instanceof RegExp && entry.test.test("file.css");
        if (handlesCss && Array.isArray(entry.use)) entry.use.push(require.resolve("@tailwindcss/turbopack"));
      }
    }
    return config;
  },
};

export default nextConfig;
