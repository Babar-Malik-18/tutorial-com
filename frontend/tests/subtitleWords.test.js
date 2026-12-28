import { describe, expect, it } from "vitest";
import { subtitleWords, trimPhrase } from "@/lib/subtitleWords";

describe("picking subtitle words for AskTutor (M6-FE-4)", () => {
  it("splits at spaces, and Chinese into words that join back to the same line", () => {
    expect(subtitleWords("Ambient occlusion  darkens the corners.", "en")).toEqual({ words: ["Ambient", "occlusion", "darkens", "the", "corners."], gap: " " });
    const line = "在本课中，你将学习 PHP 的数组。";
    const { words, gap } = subtitleWords(line, "zh");
    expect(words.length).toBeGreaterThan(4);
    expect(words.join(gap)).toBe(line);
    expect(subtitleWords("", "zh").words).toEqual([]);
  });

  it("drops the punctuation around the chosen words, never code", () => {
    expect(trimPhrase("corners.")).toBe("corners");
    expect(trimPhrase("“a closure,”")).toBe("a closure");
    expect(trimPhrase("لوپ۔")).toBe("لوپ");
    expect(trimPhrase("数组。")).toBe("数组");
    for (const code of ["print()", ".map", "C++", "C#", "$total", "items[0]"]) expect(trimPhrase(code)).toBe(code);
  });
});
