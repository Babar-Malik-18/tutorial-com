/**
 * Path prefix when the site is served from a sub-folder (the GitHub Pages demo is served from /<repository>/).
 * next/link and next/router add it on their own; plain URLs (full page loads) go through withBasePath.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const withBasePath = (path) => `${BASE_PATH}${path}`;
