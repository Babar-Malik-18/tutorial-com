/**
 * Matching for the catalog search (M8-FE-1). Pure functions over plain text; the demo mode uses the same file
 * (frontend/src/lib/search.js), so change both together.
 *
 * Every word typed must be found in the title, the Tutor's name, the programming language, the level or price, a lesson
 * title or the description. Words that say nothing about the topic ("how to", "tutorial", "course") are left out.
 */
const FILLER = new Set("a about an and by do for from how i in is learn my of on or the to tutorial tutorials course courses use using video videos what with".split(" "));
const ALIASES = { js: "javascript", py: "python", cpp: "c++", csharp: "c#" };
const LETTER = /[\p{L}\p{M}\p{N}]/u;
const EDGES = /^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}+#]+$/gu; // punctuation around a word; "c++" and "c#" keep theirs

const plain = (text) => String(text ?? "").normalize("NFKC").toLowerCase();
const phraseOf = (q) => plain(q).trim().replace(/\s+/g, " ");

export const SEARCH_MAX = 100; // characters
/** What is sent to the search: trimmed, and never longer than it accepts (a shared link can hold anything). */
export const searchText = (q) => String(q ?? "").trim().slice(0, SEARCH_MAX).trim();

/** The words to look for. A search of filler words or signs only is taken literally, so it never means "everything". */
export function searchTerms(q) {
  const phrase = phraseOf(q);
  if (!phrase) return [];
  const words = phrase.split(/[\s,;/|–—-]+/).filter(Boolean).map((w) => w.replace(EDGES, "") || w);
  const topic = words.filter((w) => !FILLER.has(w));
  return topic.length ? topic : words.length ? words : [phrase];
}

/** The word itself, the language it stands for ("js") and its singular ("loops" also finds "loop"). */
const formsOf = (term) => [term, ALIASES[term], term.length > 3 && term.endsWith("s") ? term.slice(0, -1) : null].filter(Boolean);

/** 2 = the whole word, 1 = part of a word, 0 = not there. One or two letters must start a word, or "ai" would find "explain". */
function strength(term, text) {
  let best = 0;
  for (let i = text.indexOf(term); i !== -1; i = text.indexOf(term, i + 1)) {
    const starts = i === 0 || !LETTER.test(text[i - 1]);
    if (!starts && term.length < 3) continue;
    const next = text[i + term.length];
    if (starts && (next === undefined || !LETTER.test(next))) return 2;
    best = 1;
  }
  return best;
}
const strongest = (forms, text) => Math.max(...forms.map((f) => strength(f, text)));

const LANGUAGES = ["python", "javascript", "java", "c++", "c#", "php"];
/** A language by its full name, or by its first letters while it is being typed. "java" is Java, never JavaScript. */
const isLanguage = (forms, language) => Boolean(language) && forms.some((f) => f === language || (!LANGUAGES.includes(f) && language.startsWith(f)));

/** What can be searched in one item. `tags` are single words such as the level and "free"; `lessons` are lesson titles. */
export const searchEntry = ({ title, tutor, language, tags = [], lessons = [], description }) => ({
  title: plain(title),
  tutor: plain(tutor),
  language: plain(language),
  tags: tags.filter(Boolean).map(plain),
  body: plain([...lessons, description].filter(Boolean).join("\n")),
});

/** How well an item answers the search; 0 = no match. Titles count most, then Tutor and language, then the rest. */
export function relevance(q, terms, entry, { withBody = true } = {}) {
  if (!terms.length) return 1;
  let score = 0;
  for (const term of terms) {
    const forms = formsOf(term);
    const inTitle = strongest(forms, entry.title);
    const inTutor = strongest(forms, entry.tutor);
    const inBody = withBody ? strongest(forms, entry.body) : 0;
    const points =
      (inTitle ? 2 + inTitle : 0) +
      (inTutor ? 1 + inTutor : 0) +
      (isLanguage(forms, entry.language) ? 2 : 0) +
      (withBody && forms.some((f) => entry.tags.includes(f)) ? 1 : 0) +
      (inBody && (term.length > 2 || inBody === 2) ? 1 : 0);
    if (!points) return 0;
    score += points;
  }
  const phrase = phraseOf(q);
  return score + (entry.title === phrase ? 10 : phrase.includes(" ") && entry.title.includes(phrase) ? 5 : 0);
}

/** Edit distance (insert, delete, replace, swap two neighbours), or Infinity once it must exceed `limit`. */
function distance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return Infinity;
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const swap = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? rows[i - 2][j - 2] + 1 : Infinity;
      row.push(Math.min(rows[i - 1][j] + 1, row[j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), swap));
    }
    if (Math.min(...row) > limit) return Infinity;
    rows.push(row);
  }
  return rows[a.length][b.length];
}

/**
 * The search that was probably meant ("pythn" → "python"), or null. Only when nothing at all matches what was typed, and
 * only with words from what is published. Short words are left alone: "dart" is not a misspelt "data".
 */
export function correctedTerms(q, entries) {
  const terms = searchTerms(q);
  if (!terms.length || entries.some((e) => relevance(q, terms, e))) return null;
  const words = [...new Set(entries.flatMap((e) => [e.title, e.tutor, e.language, ...e.tags].join(" ").split(/[^\p{L}\p{M}\p{N}+#]+/u)))].filter((w) => w.length > 3);
  const fixed = terms.map((term) => {
    if (term.length < 5 || entries.some((e) => relevance(term, [term], e))) return term;
    let limit = term.length < 8 ? 1 : 2;
    let best = term;
    for (const word of words) {
      const d = distance(term, word, limit);
      if (d <= limit && d > 0) {
        best = word;
        limit = d - 1;
        if (!limit) break;
      }
    }
    return best;
  });
  return fixed.some((t, i) => t !== terms[i]) && entries.some((e) => relevance(fixed.join(" "), fixed, e)) ? fixed : null;
}
