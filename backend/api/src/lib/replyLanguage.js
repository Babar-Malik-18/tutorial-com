/**
 * AskTutor's reply language (M6-FE-9; owner's request, 2026-12-28): the one the student chose, whatever language the question,
 * the subtitles or the earlier messages are in, unless the question itself asks for another.
 */
export const LANGUAGES = { en: "English", ur: "Urdu", hi: "Hindi", bn: "Bengali", zh: "Simplified Chinese" };
const WRITTEN = { en: "", ur: ", written in the Urdu script and never in Roman letters", hi: ", written in the Devanagari script and never in Roman letters", bn: ", written in the Bengali script and never in Roman letters", zh: ", written in Chinese characters" };
const SCRIPT = { en: /\p{Script=Latin}/u, ur: /\p{Script=Arabic}/u, hi: /\p{Script=Devanagari}/u, bn: /\p{Script=Bengali}/u, zh: /\p{Script=Han}/u };
const NAMES_A_LANGUAGE = /\b(?:english|angrezi|urdu|hindi|bengali|bangla|bangali|chinese|mandarin)\b|انگریزی|اردو|ہندی|بنگالی|چینی|अंग्रेज|उर्दू|हिंदी|हिन्दी|बंगाली|चीनी|ইংরেজি|উর্দু|হিন্দি|বাংলা|চীনা|英[语文]|乌尔都|印地|孟加拉|中文/i;
const RETRY_MS = 8000;

export const languageRule = (language) =>
  `Reply in ${LANGUAGES[language]}, the language the student chose${WRITTEN[language]}. Do so even when the question or the earlier messages are in another language or script. Only if the question itself asks for a reply in another language, use that language. Code and common technical terms stay in English.`;

/** Whether the prose of an answer, without its code and links, is written in the script of `language`. */
export function inLanguage(text, language) {
  const letters = text.replace(/```[\s\S]*?```|`[^`]*`|\]\([^()\n]{0,300}\)/g, " ").match(/\p{L}/gu) ?? [];
  return letters.length < 20 || letters.filter((ch) => SCRIPT[language].test(ch)).length / letters.length >= 0.2;
}

/**
 * Asks for an answer in the chosen language. An answer in a clearly different script is asked for once more, when
 * `mayRetry()` agrees: the second call counts against the student's limits like the first.
 */
export async function answerIn(aiTutor, { system, messages, language, mayRetry }) {
  const last = messages.at(-1);
  const ask = (note, extra) => aiTutor.answer({ system, messages: [...messages.slice(0, -1), { ...last, content: `${last.content}\n\n(${note})` }], ...extra });
  const answer = await ask(`Reply in ${LANGUAGES[language]}${WRITTEN[language]}, unless I asked for another language.`);
  if (inLanguage(answer, language) || NAMES_A_LANGUAGE.test(last.content) || !(await mayRetry())) return answer;
  return ask(`Write the whole reply in ${LANGUAGES[language]}${WRITTEN[language]}.`, { timeoutMs: RETRY_MS }).catch(() => answer);
}
