import { ApiError } from "./errors.js";

/**
 * The AI service behind AskTutor (M6, SI-04, D9). It sits behind one method, `answer({ system, messages })`, so the provider
 * can be replaced without touching the routes, and tests use a fake. The key is read from the server's environment only and is
 * never sent to the browser. Without a key the service reports `configured: false` and AskTutor says so honestly.
 */
export const LIMITATION_MESSAGE = "AskTutor can't answer that right now. The question may be outside what it can help with, or the AI service is busy. Please rephrase it or try again in a moment.";

export function createAiTutor(config) {
  if (!config.ANTHROPIC_API_KEY) {
    return {
      configured: false,
      async answer() {
        throw new ApiError(503, "AI_UNAVAILABLE", "AskTutor is not set up on this server: no AI service key is configured.");
      },
    };
  }
  let client;
  return {
    configured: true,
    async answer({ system, messages }) {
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
        // A refusal, a timeout or any provider failure becomes the limitation message (ERR-02); details stay out of the response.
        console.error(`AskTutor AI call failed: ${error?.status ?? ""} ${error?.name ?? "Error"}`);
        throw new ApiError(502, "AI_LIMITATION", LIMITATION_MESSAGE);
      }
    },
  };
}
