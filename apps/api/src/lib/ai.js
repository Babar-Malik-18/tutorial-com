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
  return new ApiError(502, "AI_LIMITATION", LIMITATION_MESSAGE);
};

/** Google Gemini through its REST API (generateContent). No SDK needed. */
function gemini(config) {
  return async ({ system, messages }) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.GEMINI_MODEL)}:generateContent`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": config.GEMINI_API_KEY },
        signal: AbortSignal.timeout(config.AI_TIMEOUT_MS),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
          generationConfig: { maxOutputTokens: config.AI_MAX_TOKENS },
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status, code: payload.error?.status });
      const candidate = payload.candidates?.[0];
      if (payload.promptFeedback?.blockReason || !candidate || ["SAFETY", "RECITATION", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(candidate.finishReason)) throw new Error("blocked");
      const text = (candidate.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
      if (!text) throw new Error("empty answer");
      return text;
    } catch (error) {
      throw limitation(error);
    }
  };
}

/** Anthropic Claude through the official SDK, as an alternative provider. */
function anthropic(config) {
  let client;
  return async ({ system, messages }) => {
    try {
      if (!client) {
        const { default: Anthropic } = await import("@anthropic-ai/sdk");
        client = new Anthropic({ apiKey: config.ANTHROPIC_API_KEY, timeout: config.AI_TIMEOUT_MS, maxRetries: 1 });
      }
      const response = await client.messages.create({ model: config.AI_MODEL, max_tokens: config.AI_MAX_TOKENS, system, messages });
      if (response.stop_reason === "refusal") throw new Error("refused");
      const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
      if (!text) throw new Error("empty answer");
      return text;
    } catch (error) {
      throw limitation(error);
    }
  };
}

export function createAiTutor(config) {
  if (config.GEMINI_API_KEY) return { configured: true, provider: "gemini", answer: gemini(config) };
  if (config.ANTHROPIC_API_KEY) return { configured: true, provider: "anthropic", answer: anthropic(config) };
  return {
    configured: false,
    provider: null,
    async answer() {
      throw new ApiError(503, "AI_UNAVAILABLE", "AskTutor is not set up on this server: no AI service key is configured.");
    },
  };
}
