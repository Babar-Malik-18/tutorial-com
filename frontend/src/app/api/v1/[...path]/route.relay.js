import { relay } from "@/lib/apiRelay";

// The web app's own /api/v1, forwarded to the API (see lib/apiRelay.js). The ".relay.js" extension keeps this route out
// of the static GitHub Pages build, which has no server (next.config.mjs, pageExtensions).
const handle = async (request, { params }) => relay(request, (await params).path);

export const GET = handle;
export const HEAD = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
