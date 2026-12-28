import { ApiError } from "./errors.js";

/**
 * The AI service behind AskTutor (M6, SI-04, D9). Routes only call `answer({ system, messages })`, so the provider can be
 * replaced without touching them, and tests use a fake. Keys are read from the server's environment and never sent to the
 * browser. Provider: Google Gemini when GEMINI_API_KEY is set (the project's choice), otherwise Anthropic Claude when
 * ANTHROPIC_API_KEY is set, otherwise none: AskTutor then says plainly that it is not set up. Only lesson content and the
 * student's question are sent, never names, emails or ids (NFR-16).
 */
export const LIMITATION_MESSAGE = "AskTutor can't answer that right now. The question may be outside what it can help with, or the AI service is busy. Please rephrase it or try again in a moment.";

const limitation = (error) => {
  // Only safe fields are logged: provider messages can echo request details, so they never reach the log.
  const code = String(error?.code ?? "").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 40);
  console.error(`AskTutor AI call failed: status=${Number(error?.status) || "-"} kind=${error?.name ?? "Error"}${code ? ` code=${code}` : ""}`);
  // providerStatus lets background work tell a busy or refused service (429, 5xx, 401) from one bad request; it is never sent to clients.
  return Object.assign(new ApiError(502, "AI_LIMITATION", LIMITATION_MESSAGE), { providerStatus: Number(error?.status) || null });
};

/** Another model may answer: this one is overloaded, out of quota, slow, or no longer offered. A wrong key or request fails everywhere. */
const tryAnother = (error) => ["TimeoutError", "TypeError"].includes(error?.name) || [404, 429].includes(error?.status) || error?.status >= 500;
const LAST_WAIT_MS = 1500; // before the first model is asked once more

/**
 * Google Gemini through its REST API (generateContent). No SDK needed. A model on the free plan is often "experiencing high
 * demand" (503) for a moment, so the fallback models are asked next, then the first one again, all within the time limit.
 */
function gemini(config) {
  const models = [...new Set([config.GEMINI_MODEL, ...config.GEMINI_FALLBACK_MODELS])];
  const attempts = [...models, models[0]];
  return async ({ timeoutMs = config.AI_TIMEOUT_MS, ...input }) => {
    const deadline = Date.now() + timeoutMs;
    for (const [i, model] of attempts.entries()) {
      const last = i === attempts.length - 1;
      if (last) await new Promise((resolve) => setTimeout(resolve, Math.min(LAST_WAIT_MS, Math.max(deadline - Date.now(), 0) / 2)));
      const left = deadline - Date.now();
      try {
        return await ask(model, { ...input, timeoutMs: Math.max(1, Math.round(last ? left : left * 0.6)) }); // a slow model leaves time for the next
      } catch (error) {
        if (last || !tryAnother(error) || deadline - Date.now() < 1000) throw limitation(error);
      }
    }
  };

  async function ask(model, { system, messages, maxTokens = config.AI_MAX_TOKENS, timeoutMs, json = false }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.GEMINI_API_KEY },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: maxTokens, ...(json ? { responseMimeType: "application/json" } : {}) },
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status, code: payload.error?.status });
    const candidate = payload.candidates?.[0];
    if (payload.promptFeedback?.blockReason || !candidate || ["MAX_TOKENS", "SAFETY", "RECITATION", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(candidate.finishReason)) throw new Error("blocked");
    const text = (candidate.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
    if (!text) throw new Error("empty answer");
    return text;
  }
}

/** Anthropic Claude through the official SDK, as an alternative provider. */
function anthropic(config) {
  let client;
  return async ({ system, messages, maxTokens = config.AI_MAX_TOKENS, timeoutMs = config.AI_TIMEOUT_MS }) => {
    try {
      if (!client) {
        const { default: Anthropic } = await import("@anthropic-ai/sdk");
        client = new Anthropic({ apiKey: config.ANTHROPIC_API_KEY, timeout: config.AI_TIMEOUT_MS, maxRetries: 1 });
      }
      const response = await client.messages.create({ model: config.AI_MODEL, max_tokens: maxTokens, system, messages }, { timeout: timeoutMs });
      if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") throw new Error("incomplete");
      const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
      if (!text) throw new Error("empty answer");
      return text;
    } catch (error) {
      throw limitation(error);
    }
  };
}

export function createAiTutor(config) {
  // answer() serves AskTutor; generate() is the same call with per-use limits (subtitle translation, M7-FE-3).
  const ready = (provider, call) => ({ configured: true, provider, answer: call, generate: call });
  if (config.GEMINI_API_KEY) return ready("gemini", gemini(config));
  if (config.ANTHROPIC_API_KEY) return ready("anthropic", anthropic(config));
  const unavailable = async () => {
    throw new ApiError(503, "AI_UNAVAILABLE", "The AI service is not set up on this server: no AI service key is configured.");
  };
  return { configured: false, provider: null, answer: unavailable, generate: unavailable };
}
