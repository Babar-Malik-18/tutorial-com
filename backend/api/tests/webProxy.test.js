import { describe, expect, it } from "vitest";
import { visitorFromProxy } from "../src/lib/webProxy.js";

const KEY = "k".repeat(40);
const run = (headers, socketIp = "10.0.0.9") => {
  const req = { ip: socketIp, get: (name) => headers[name.toLowerCase()] };
  visitorFromProxy(KEY)(req, {}, () => {});
  return req.ip;
};

describe("visitor address from the web app's proxy (NFR-11)", () => {
  it("takes the first X-Forwarded-For entry only with the right key", () => {
    expect(run({ "x-web-proxy-key": KEY, "x-forwarded-for": "203.0.113.7, 10.0.0.9" })).toBe("203.0.113.7");
  });
  it("ignores the header without the key or with a wrong key", () => {
    expect(run({ "x-forwarded-for": "203.0.113.7" })).toBe("10.0.0.9");
    expect(run({ "x-web-proxy-key": "wrong", "x-forwarded-for": "203.0.113.7" })).toBe("10.0.0.9");
  });
  it("keeps the socket address when the proxy names no visitor", () => {
    expect(run({ "x-web-proxy-key": KEY })).toBe("10.0.0.9");
  });
});
