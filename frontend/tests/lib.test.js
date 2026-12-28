import { describe, expect, it } from "vitest";
import { formatCount, formatDuration, formatPrice, pluralize } from "@/lib/format";
import { computeProgress, getResumeLesson, getCourseLessons } from "@/lib/progress";
import { formatCardNumber, isEmail, luhnValid, parsePriceToMinor, passwordStrength, safeRedirectPath, validateCheckout, validateCurriculum, validateLogin, validateSignup, validateSubmission, validateVideoFile } from "@/lib/validation";
import { catalog } from "@/lib/api/mock";
import { matchesText } from "@/components/ui/FilterBar";
import { readKey, writeKey } from "@/lib/storage/localStore";

describe("format", () => {
  it("formats USD cents and free courses", () => {
    expect(formatPrice(2499)).toBe("$24.99");
    expect(formatPrice(0)).toBe("Free");
  });
  it("formats durations, counts and plurals", () => {
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatCount(45200)).toMatch(/45\.2K/);
    expect(pluralize(1, "lesson")).toBe("1 lesson");
    expect(pluralize(3, "lesson")).toBe("3 lessons");
  });
});

describe("progress (M5-FE-2)", () => {
  const course = catalog.getCourse("complete-python-masterclass");
  const lessons = getCourseLessons(course);

  it("is 0% with nothing completed and resumes at the first lesson", () => {
    expect(computeProgress(course, [])).toMatchObject({ completed: 0, percent: 0, isComplete: false });
    expect(getResumeLesson(course, []).id).toBe(lessons[0].id);
  });
  it("floors the percentage and ignores unknown lesson ids", () => {
    const p = computeProgress(course, [lessons[0].id, "not-a-lesson"]);
    expect(p.completed).toBe(1);
    expect(p.percent).toBe(Math.floor((1 / lessons.length) * 100));
  });
  it("is complete when every lesson is done", () => {
    expect(computeProgress(course, lessons.map((l) => l.id))).toMatchObject({ percent: 100, isComplete: true });
  });
});

describe("validation", () => {
  it("validates email and login", () => {
    expect(isEmail("a@b.co")).toBe(true);
    expect(isEmail("nope")).toBe(false);
    expect(validateLogin({ email: "", password: "" })).toHaveProperty("email");
    expect(validateLogin({ email: "a@b.co", password: "x" })).toEqual({});
  });
  it("validates signup and password strength", () => {
    const ok = { name: "Test User", email: "t@u.co", password: "Str0ng!pass", confirm: "Str0ng!pass", terms: true };
    expect(validateSignup(ok)).toEqual({});
    expect(validateSignup({ ...ok, confirm: "other" })).toHaveProperty("confirm");
    expect(validateSignup({ ...ok, terms: false })).toHaveProperty("terms");
    expect(passwordStrength("abc")).toBeLessThan(passwordStrength("Str0ng!pass"));
  });
  it("checks cards with Luhn and expiry", () => {
    expect(luhnValid("4242424242424242")).toBe(true);
    expect(luhnValid("4242424242424241")).toBe(false);
    expect(formatCardNumber("4242424242424242")).toBe("4242 4242 4242 4242");
    const now = new Date("2026-12-09T00:00:00Z");
    const good = { name: "A B", cardNumber: "4242 4242 4242 4242", expiry: "12/30", cvc: "123" };
    expect(validateCheckout(good, now)).toEqual({});
    expect(validateCheckout({ ...good, expiry: "01/20" }, now)).toHaveProperty("expiry");
  });
});

describe("mock catalog", () => {
  it("filters by programming-language category and free price", () => {
    const python = catalog.listCourses({ category: "python" });
    expect(python.length).toBeGreaterThan(0);
    expect(python.every((c) => c.categoryId === "python")).toBe(true);
    expect(catalog.listCourses({ price: "free" }).every((c) => c.priceMinor === 0)).toBe(true);
  });
  it("searches by keyword", () => {
    expect(catalog.listCourses({ q: "pandas" }).map((c) => c.id)).toContain("python-data-analysis-pandas");
    expect(catalog.listCourses({ q: "zzzz-no-match" })).toEqual([]);
    const videos = [{ id: "v1", type: "Video", title: "Closures", tutorId: "t-alan-smith", categoryId: "javascript", durationSec: 60 }];
    const found = catalog.searchFixtures({ q: "javascirpt" }, videos);
    expect(found).toMatchObject({ correctedTo: "javascript", videos: [{ id: "v1" }] });
    expect(found.courses.length).toBeGreaterThan(0);
    expect(catalog.searchFixtures({ q: "closures" }, videos)).toMatchObject({ courses: expect.any(Array), videos: [{ id: "v1" }], correctedTo: null });
    expect(catalog.searchFixtures({ duration: "long" }, videos).videos).toEqual([]);
  });
  it("list search boxes match every word in any order, across the fields", () => {
    expect(matchesText("alan  python", "Python Basics", "Dr. Alan Smith")).toBe(true);
    expect(matchesText("alan java", "Python Basics", "Dr. Alan Smith")).toBe(false);
    expect(matchesText("  ", "x")).toBe(true);
  });
});

describe("safeRedirectPath (open-redirect guard)", () => {
  const origin = "https://app.example";
  it("keeps same-origin paths with query and hash", () => {
    expect(safeRedirectPath("/courses/x?tab=1#a", origin)).toBe("/courses/x?tab=1#a");
    expect(safeRedirectPath("/my-courses", origin)).toBe("/my-courses");
  });
  const BS = String.fromCharCode(92); // backslash
  it.each(["https://evil.com", "//evil.com", `/${BS}evil.com`, `/${BS}/evil.com`, "/.//evil.com", "/a/..//evil.com", "/%2e//evil.com", "javascript:alert(1)", "evil.com", "", null, undefined])(
    "rejects %s",
    (value) => {
      expect(safeRedirectPath(value, origin)).toBeNull();
    },
  );
  it("rejects raw control characters", () => {
    expect(safeRedirectPath("/a\nb", origin)).toBeNull();
    expect(safeRedirectPath("/\t/evil.com", origin)).toBeNull();
  });
});


describe("upload and course validation (M3-FE-1, M3-FE-9, M3-FE-10)", () => {
  it("rejects unsupported formats, empty files and files over 100 MB", () => {
    expect(validateVideoFile({ name: "a.mp4", type: "video/mp4", size: 1000 })).toEqual({});
    expect(validateVideoFile({ name: "a.avi", type: "video/x-msvideo", size: 1000 }).file).toMatch(/Unsupported/);
    expect(validateVideoFile({ name: "a.mp4", type: "video/mp4", size: 101 * 1024 * 1024 }).file).toMatch(/100 MB/);
    expect(validateVideoFile(null).file).toBeDefined();
  });

  it("parses prices to integer cents", () => {
    expect(parsePriceToMinor("")).toBe(0);
    expect(parsePriceToMinor("24.99")).toBe(2499);
    expect(parsePriceToMinor("12")).toBe(1200);
    expect(parsePriceToMinor("-1")).toBeNull();
    expect(parsePriceToMinor("abc")).toBeNull();
    expect(parsePriceToMinor("1000")).toBeNull();
  });

  it("validates curriculum structure", () => {
    expect(validateCurriculum([])).toBeTruthy();
    expect(validateCurriculum([{ title: "", lessons: [{ title: "x" }] }])).toMatch(/section 1/);
    expect(validateCurriculum([{ title: "Intro", lessons: [{ title: " " }] }])).toMatch(/Intro/);
    expect(validateCurriculum([{ title: "Intro", lessons: [{ title: "Hello" }] }])).toBeNull();
  });

  it("requires complete details for a submission", () => {
    const video = { type: "Video", title: "Closures explained", description: "How closures capture variables.", categoryId: "javascript", file: { name: "a.mp4" } };
    expect(validateSubmission(video)).toEqual({});
    expect(Object.keys(validateSubmission({ ...video, title: "x", categoryId: "ruby", file: null }))).toEqual(["title", "categoryId", "file"]);
    const course = { ...video, type: "Course", file: undefined, level: "Beginner", priceMinor: 0, sections: [{ title: "A", lessons: [{ title: "B" }] }] };
    expect(validateSubmission(course)).toEqual({});
    expect(validateSubmission({ ...course, priceMinor: "abc", level: "" })).toHaveProperty("priceMinor");
  });
});


describe("localStore snapshots", () => {
  it("returns the same object to readers that use different fallbacks (no render loops)", () => {
    writeKey("k", { a: 1 });
    const first = readKey("k", {});
    const second = readKey("k", []);
    expect(second).toBe(first);
    expect(readKey("k", {})).toBe(first);
    expect(readKey("missing", "fb")).toBe("fb");
  });
});
