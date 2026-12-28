import http from "node:http";
import https from "node:https";

/**
 * Client for the language service (backend/language, CON-4, D10): speech to subtitle cues with faster-whisper.
 * It uses node:http rather than fetch because a transcription can take many minutes before the first response byte,
 * longer than fetch's built-in header timeout. The video is streamed, never held in memory.
 */
export function createLanguageService(config) {
  if (!config.LANGUAGE_SERVICE_URL) {
    return { configured: false, health: async () => false, transcribe: async () => Promise.reject(Object.assign(new Error("not configured"), { status: 503 })) };
  }
  const base = new URL(config.LANGUAGE_SERVICE_URL);
  const client = base.protocol === "https:" ? https : http;

  const call = ({ method, path, headers = {}, body, timeoutMs }) =>
    new Promise((resolve, reject) => {
      const req = client.request(new URL(path, base), { method, headers: { "X-Service-Key": config.LANGUAGE_SERVICE_KEY, ...headers } }, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("error", reject);
        res.on("end", () => {
          let json = null;
          try {
            json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          } catch {
            // not JSON: reported by status below
          }
          resolve({ status: res.statusCode, json });
        });
      });
      req.setTimeout(timeoutMs, () => req.destroy(Object.assign(new Error("timeout"), { code: "TIMEOUT" })));
      req.on("error", reject);
      if (body) body.on("error", (e) => req.destroy(e)).pipe(req);
      else req.end();
    });

  return {
    configured: true,
    async health() {
      try {
        return (await call({ method: "GET", path: "/health", timeoutMs: 3000 })).status === 200;
      } catch {
        return false;
      }
    },
    /**
     * Resolves to { language, probability, duration, cues: [{ start, end, text }] }; rejects with `status` and `code` on
     * failure. With `maxSeconds`, the service measures the audio itself and refuses a longer one (422 TOO_LONG).
     */
    async transcribe(stream, sizeBytes, language, { maxSeconds } = {}) {
      const query = new URLSearchParams({ ...(language && { language }), ...(maxSeconds && { maxSeconds: String(maxSeconds) }) });
      const r = await call({ method: "POST", path: `/v1/transcribe?${query}`, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(sizeBytes) }, body: stream, timeoutMs: 2 * 60 * 60_000 });
      if (r.status === 200 && r.json?.data) return r.json.data;
      throw Object.assign(new Error(`language service ${r.status}`), { status: r.status, code: r.json?.error?.code });
    },
  };
}
