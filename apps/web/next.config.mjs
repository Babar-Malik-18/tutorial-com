import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
