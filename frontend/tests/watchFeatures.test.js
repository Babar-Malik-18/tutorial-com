import { describe, expect, it } from "vitest";
import { engage } from "@/lib/api/mock";
import { chapterAt, chaptersToText, formatStamp, parseChapters } from "@/lib/chapters";
import { continueWatching, recommendCourses } from "@/lib/recommend";
import { threadComments } from "@/components/watch/Comments";
import { isWatchPath, miniPlayer } from "@/lib/miniPlayer";

describe("chapters (M3-FE-12)", () => {
  it("reads 'm:ss Title' lines, sorts them, and names lines it can't use", () => {
    const { chapters, errors } = parseChapters("1:30 Setup\n0:00 Intro\nnot a line\n1:30 Again\n12:00 Too late\n1:02:03 Long", 600);
    expect(chapters).toEqual([{ at: 0, title: "Intro" }, { at: 90, title: "Setup" }]);
    expect(errors).toHaveLength(4);
    expect(parseChapters("1:02:03 - Deep dive").chapters).toEqual([{ at: 3723, title: "Deep dive" }]);
    expect(chaptersToText(chapters)).toBe("0:00 Intro\n1:30 Setup");
    expect(formatStamp(3723)).toBe("1:02:03");
    expect(chapterAt(chapters, 45)?.title).toBe("Intro");
    expect(chapterAt(chapters, 95)?.title).toBe("Setup");
    expect(chapterAt([{ at: 10, title: "Late" }], 5)).toBeNull();
  });
});

describe("recommendations and continue watching (M4-FE-10)", () => {
  const courses = [
    { id: "py1", categoryId: "python", tutorId: "t1", views: 5 },
    { id: "py2", categoryId: "python", tutorId: "t2", views: 1 },
    { id: "js1", categoryId: "javascript", tutorId: "t3", views: 100 },
    { id: "go1", categoryId: "go", tutorId: "t4", views: 0 },
  ];
  it("prefers what was watched and who is followed, and leaves out enrolled and watched courses", () => {
    const history = [{ courseId: "py1", lessonId: "py1-l1" }];
    const out = recommendCourses({ courses, history, limit: 3 });
    expect(out.personal).toBe(true);
    expect(out.because).toBe("python");
    expect(out.items.map((c) => c.id)).toEqual(["py2", "js1", "go1"]);
    expect(recommendCourses({ courses, history, enrolledIds: ["py2"], followed: ["t4"], limit: 2 }).items.map((c) => c.id)).toEqual(["go1", "js1"]);
  });
  it("falls back to the newest list with no history", () => {
    expect(recommendCourses({ courses, limit: 2 })).toMatchObject({ personal: false, items: [courses[0], courses[1]] });
  });
  it("lists unfinished lessons only", () => {
    const history = [
      { lessonId: "a", fraction: 0.4 },
      { lessonId: "b", fraction: 0.97 },
      { lessonId: "c" },
      { lessonId: "d", fraction: 0.2 },
    ];
    expect(continueWatching({ history, completedIds: ["d"] }).map((h) => h.lessonId)).toEqual(["a", "c"]);
  });
});

describe("comments with replies, pins and likes (M4-FE-8)", () => {
  const tutor = { id: "u-t", name: "Tutor", roles: ["student", "tutor"], tutorId: "t1" };
  const ann = { id: "u-ann", name: "Ann", roles: ["student"] };
  it("threads replies, pins one comment and counts likes per user", async () => {
    const lesson = "wf-lesson";
    await engage.comments.add(ann, lesson, "First");
    await engage.comments.add(ann, lesson, "Second");
    const [second, first] = engage.comments.list(lesson);
    await expect(engage.comments.add(ann, lesson, "Me too", { parentId: first.id })).rejects.toThrow(/Only the Tutor/);
    await engage.comments.add(tutor, lesson, "Good question", { parentId: first.id, asTutor: true });
    await engage.comments.pin(tutor, lesson, first.id, true);
    await engage.comments.like(ann, lesson, first.id, true);
    await engage.comments.like(tutor, lesson, first.id, true);
    await engage.comments.like(ann, lesson, first.id, false);
    const threads = threadComments(engage.comments.list(lesson));
    expect(threads.map((t) => t.text)).toEqual(["First", "Second"]);
    expect(threads[0]).toMatchObject({ pinned: true, likedBy: ["u-t"] });
    expect(threads[0].replies.map((r) => [r.text, r.byTutor])).toEqual([["Good question", true]]);
    await engage.comments.remove(tutor, lesson, first.id, { asTutor: true });
    expect(engage.comments.list(lesson).map((c) => c.id)).toEqual([second.id]);
  });
});

describe("following and the mini player", () => {
  it("follows a Tutor once and never oneself", async () => {
    const me = { id: "u-f", name: "F", roles: ["student"] };
    await engage.follows.toggle(me, "t-x");
    expect(engage.follows.list("u-f")).toEqual(["t-x"]);
    await engage.follows.toggle(me, "t-x");
    expect(engage.follows.list("u-f")).toEqual([]);
    await expect(engage.follows.toggle({ ...me, tutorId: "t-me" }, "t-me")).rejects.toThrow(/yourself/);
  });
  it("knows watch pages and holds one item", () => {
    expect(isWatchPath("/videos/abc")).toBe(true);
    expect(isWatchPath("/courses/c1/learn/l1")).toBe(true);
    expect(isWatchPath("/courses/c1")).toBe(false);
    miniPlayer.open({ title: "A", href: "/videos/a" });
    expect(miniPlayer.get()).toMatchObject({ title: "A" });
    miniPlayer.close();
    expect(miniPlayer.get()).toBeNull();
  });
});
