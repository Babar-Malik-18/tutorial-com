/**
 * Server-side relay from the web app's own /api/v1 to the API (NFR-11, NFR-20).
 *
 * On the free hosting the web app and the API live on two different sites. Safari blocks the API's cookies there, so
 * signing in fails. Built with NEXT_PUBLIC_API_BASE_URL=/api/v1, the browser only ever talks to the web app's address and
 * this relay forwards each request. The API's cookies then belong to the web app's site and every browser keeps them.
 *
 * Bodies stream both ways, so 100 MB uploads and video range requests are not held in memory and have no 30-second cut.
 * The visitor's address goes along with the shared WEB_PROXY_KEY, which the API requires before it trusts the address.
 */

// Headers that describe one connection, not the request; the relay's own connection sets its own.
const HOP_BY_HOP = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "host", "x-web-proxy-key", "x-forwarded-for"]);

/**
 * The visitor's address: the last X-Forwarded-For entry, which the host's own proxy (Render) appends. Earlier entries
 * come from the visitor's request and could be anything, so they are never used (the same rule as TRUST_PROXY=1).
 */
export function visitorAddress(headers) {
  return String(headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean).pop() ?? "";
}

/** The request headers to send to the API. */
export function upstreamHeaders(headers, { key } = {}) {
  const out = new Headers();
  for (const [name, value] of headers) if (!HOP_BY_HOP.has(name.toLowerCase())) out.set(name, value);
  const visitor = visitorAddress(headers);
  if (visitor && key) {
    out.set("x-forwarded-for", visitor);
    out.set("x-web-proxy-key", key);
  }
  return out;
}

/** The response headers to send back. Every Set-Cookie is kept; fetch has already decoded a compressed body. */
export function downstreamHeaders(headers) {
  const out = new Headers();
  for (const [name, value] of headers) {
    const lower = name.toLowerCase();
    if (lower === "set-cookie" || HOP_BY_HOP.has(lower)) continue;
    out.set(name, value);
  }
  for (const cookie of headers.getSetCookie?.() ?? []) out.append("set-cookie", cookie);
  if (headers.get("content-encoding")) {
    out.delete("content-encoding");
    out.delete("content-length");
  }
  return out;
}

/** Forwards `request` (its path after /api/v1) to the API and returns the API's answer. */
export async function relay(request, path, { origin = process.env.API_ORIGIN, key = process.env.WEB_PROXY_KEY, fetchImpl = fetch } = {}) {
  if (!origin) return Response.json({ success: false, error: { code: "NOT_FOUND", message: "That endpoint does not exist." } }, { status: 404 });
  const url = new URL(request.url);
  const target = `${origin.replace(/\/+$/, "")}/api/v1/${path.map(encodeURIComponent).join("/")}${url.search}`;
  const hasBody = !["GET", "HEAD"].includes(request.method);
  try {
    const res = await fetchImpl(target, {
      method: request.method,
      headers: upstreamHeaders(request.headers, { key }),
      body: hasBody ? request.body : undefined,
      duplex: hasBody ? "half" : undefined,
      redirect: "manual", // a redirect (e.g. to a file) is the browser's to follow
      signal: request.signal,
    });
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: downstreamHeaders(res.headers) });
  } catch (err) {
    if (request.signal?.aborted) return new Response(null, { status: 499 });
    console.error("API relay failed:", err?.message ?? err);
    return Response.json({ success: false, error: { code: "SERVICE_UNAVAILABLE", message: "The server can't be reached right now. Try again in a minute." } }, { status: 502 });
  }
}
