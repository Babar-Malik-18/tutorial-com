import { safeEqual } from "./auth.js";

/**
 * Through the web app's /api/v1 proxy every request arrives from the web server, so the proxy names the visitor (the
 * first X-Forwarded-For entry) and proves it with the shared WEB_PROXY_KEY. Without the key the address is never taken
 * from a header, so a direct caller cannot pick an address to dodge the rate limits (NFR-11).
 */
export function visitorFromProxy(key) {
  return (req, _res, next) => {
    if (safeEqual(req.get("x-web-proxy-key"), key)) {
      const visitor = String(req.get("x-forwarded-for") ?? "").split(",")[0].trim();
      if (visitor) Object.defineProperty(req, "ip", { value: visitor, configurable: true });
    }
    next();
  };
}
