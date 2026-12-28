/**
 * The pieces of a subtitle line a viewer can pick for AskTutor (M6-FE-4), and what stands between them. Chinese is written
 * without spaces, so its words come from the browser's word segmenter; punctuation stays with the word before it.
 */
export function subtitleWords(text, language) {
  if (language !== "zh" || !globalThis.Intl?.Segmenter) return { words: text.split(/\s+/).filter(Boolean), gap: " " };
  const words = [];
  for (const { segment, isWordLike } of new Intl.Segmenter("zh", { granularity: "word" }).segment(text)) {
    if (isWordLike || !words.length) words.push(segment);
    else words[words.length - 1] += segment;
  }
  return { words, gap: "" };
}

/** Chosen words without the quotes and sentence marks around them: “corners.” asks about corners. Code such as print() or .map stays whole. */
export function trimPhrase(text) {
  return text.trim().replace(/^["'“”‘’«»]+/u, "").replace(/["'“”‘’«».,;:!?…۔،؛؟।。，、；：！？]+$/u, "").trim();
}
