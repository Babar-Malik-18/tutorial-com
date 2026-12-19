import { describe, expect, it, vi } from "vitest";
import { downstreamHeaders, relay, upstreamHeaders, visitorAddress } from "@/lib/apiRelay";

const KEY = "k".repeat(40);

describe("API relay (NFR-11, NFR-20)", () => {
  it("names the visitor by the last forwarded address, never one the visitor wrote", () => {
    expect(visitorAddress(new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" }))).toBe("203.0.113.7");
    expect(visitorAddress(new Headers())).toBe("");
  });

  it("drops connection headers and any key or address the visitor sent; adds its own with the key", () => {
    const out = upstreamHeaders(new Headers({ host: "web", connection: "keep-alive", "x-web-proxy-key": "fake", "x-forwarded-for": "6.6.6.6, 203.0.113.7", cookie: "a=1", "x-csrf-token": "t" }), { key: KEY });
    expect(out.get("host")).toBeNull();
    expect(out.get("connection")).toBeNull();
    expect(out.get("cookie")).toBe("a=1");
    expect(out.get("x-csrf-token")).toBe("t");
    expect(out.get("x-forwarded-for")).toBe("203.0.113.7");
    expect(out.get("x-web-proxy-key")).toBe(KEY);
    expect(upstreamHeaders(new Headers({ "x-forwarded-for": "203.0.113.7" })).get("x-web-proxy-key")).toBeNull();
  });

  it("keeps every cookie and removes the encoding of a body fetch already decoded", () => {
    const headers = new Headers([["set-cookie", "access=1; Path=/"], ["set-cookie", "csrf=2; Path=/"], ["content-encoding", "gzip"], ["content-length", "10"], ["content-type", "application/json"]]);
    const out = downstreamHeaders(headers);
    expect(out.getSetCookie()).toEqual(["access=1; Path=/", "csrf=2; Path=/"]);
    expect(out.get("content-encoding")).toBeNull();
    expect(out.get("content-length")).toBeNull();
    expect(out.get("content-type")).toBe("application/json");
  });

  it("forwards method, path, query and body, and passes redirects back unfollowed", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 302, headers: { location: "https://files.example/v.mp4" } }));
    const req = new Request("https://web.example/api/v1/media/abc?x=1", { method: "PUT", body: "data", duplex: "half", headers: { "x-forwarded-for": "203.0.113.7" } });
    const res = await relay(req, ["media", "abc"], { origin: "https://api.example/", key: KEY, fetchImpl });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.example/api/v1/media/abc?x=1");
    expect(init).toMatchObject({ method: "PUT", redirect: "manual", duplex: "half" });
    expect(init.headers.get("x-web-proxy-key")).toBe(KEY);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://files.example/v.mp4");
  });

  it("answers 502 when the API can't be reached, and 404 when no API is configured", async () => {
    const down = await relay(new Request("https://web.example/api/v1/health"), ["health"], { origin: "https://api.example", fetchImpl: async () => { throw new Error("ECONNREFUSED"); } });
    expect(down.status).toBe(502);
    expect((await down.json()).error.code).toBe("SERVICE_UNAVAILABLE");
    expect((await relay(new Request("https://web.example/api/v1/health"), ["health"], { origin: "" })).status).toBe(404);
  });
});
