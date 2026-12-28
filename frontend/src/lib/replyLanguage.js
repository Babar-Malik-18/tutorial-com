const LANGUAGE_WORDS = { en: "english|angrezi", ur: "urdu", hi: "hindi", bn: "bengali|bangla|bangali", zh: "chinese|mandarin" };
/** The same request in the other platform languages, such as “ہندی میں” or “用中文”. */
const NATIVE = {
  en: /انگریزی میں|अंग्रे(?:ज़|ज)ी में|ইংরেজিতে|用英[语文]/,
  ur: /اردو میں|उर्दू में|উর্দুতে|用乌尔都语/,
  hi: /ہندی میں|हि(?:ं|न्)दी में|হিন্দিতে|用印地语/,
  bn: /بنگالی میں|बं(?:गाली|गला) में|বাংলায়|বাংলায়|用孟加拉语/,
  zh: /چینی میں|चीनी में|চীনা ভাষায়|用中文/,
};
/**
 * The reply language a question asks for ("reply in Hindi", "Urdu mein batao"), or null (M6-FE-9). A question that only
 * mentions a language ("How do I print Urdu text in Python?") does not count.
 */
export function requestedLanguage(text) {
  const question = String(text ?? "");
  const asked = Object.entries(LANGUAGE_WORDS).filter(
    ([code, words]) =>
      NATIVE[code].test(question) ||
      new RegExp(
        `\\b(?:reply|replies|answer|respond|explain|speak|talk|tell me|continue|switch|change)\\b[^.?!]{0,40}\\b(?:in|to|into)\\s+(?:${words})\\b|^\\s*in\\s+(?:${words})\\b|\\b(?:${words})\\s+(?:mein|main|mai|me)\\b`,
        "i",
      ).test(question),
  );
  return asked.length === 1 ? asked[0][0] : null;
}
