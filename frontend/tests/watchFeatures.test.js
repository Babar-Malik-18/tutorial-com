import { describe, expect, it } from "vitest";
import { engage, review, team } from "@/lib/api/mock";
import { writeKey } from "@/lib/storage/localStore";
import { CHECKER_LIMIT, queueOrder, reviewProgressOf, reviewWeight, workLabel } from "@/lib/governance";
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

describe("owner's pass 5 (2026-12-15)", () => {
  it("renames and deletes the learner's own playlists, never Watch later", async () => {
    const me = { id: "u-pl", name: "P", roles: ["student"] };
    await engage.playlists.create(me, "Revision");
    await engage.playlists.create(me, "Exam prep");
    const revision = engage.playlists.list(me.id).find((p) => p.name === "Revision");
    await engage.playlists.rename(me, revision.id, "Weekend");
    expect(engage.playlists.list(me.id).map((p) => p.name)).toEqual(["Watch later", "Weekend", "Exam prep"]);
    await expect(engage.playlists.rename(me, revision.id, "exam PREP")).rejects.toThrow(/already have/);
    const later = engage.playlists.list(me.id).find((p) => p.name === "Watch later");
    await expect(engage.playlists.rename(me, later.id, "Later")).rejects.toThrow(/always there/);
    await expect(engage.playlists.remove(me, later.id)).rejects.toThrow(/always there/);
    await engage.playlists.remove(me, revision.id);
    expect(engage.playlists.list(me.id).map((p) => p.name)).toEqual(["Watch later", "Exam prep"]);
  });

  it("shows a Tutor their followers, with private learners kept anonymous", async () => {
    const tutor = { id: "u-tutor", tutorId: "t-alan-smith", roles: ["student", "tutor"] };
    expect(await engage.follows.mine({ id: "u-student", roles: ["student"] })).toBeNull();
    await engage.follows.toggle({ id: "u-student", roles: ["student"] }, "t-alan-smith");
    let mine = await engage.follows.mine(tutor);
    expect(mine).toMatchObject({ total: 1, last28Days: 1 });
    expect(mine.byDay).toHaveLength(28);
    expect(mine.byDay.at(-1).followers).toBe(1);
    expect(mine.items[0]).toMatchObject({ id: "u-student", private: false });
    writeKey("tutorial-com:settings:u-student", { privacy: { profileVisible: false } });
    mine = await engage.follows.mine(tutor);
    expect(mine.items[0]).toEqual(expect.objectContaining({ id: null, name: "Private learner", private: true }));
  });

  it("counts a course by its lessons, up to all of a Checker's places", () => {
    const course = (n) => ({ type: "Course", sections: [{ lessons: Array.from({ length: n }, (_, i) => ({ id: `l${i}` })) }] });
    expect(reviewWeight({ type: "Video" })).toBe(1);
    expect(reviewWeight(course(0))).toBe(1);
    expect(reviewWeight(course(3))).toBe(3);
    expect(reviewWeight(course(9))).toBe(CHECKER_LIMIT);
    expect(workLabel({ load: 5, courses: 1, videos: 0, courseFull: true })).toBe("5/5 · reviewing a course");
    expect(workLabel({ load: 3, courses: 1, videos: 1 })).toBe("3/5 · 1 course, 1 video");
    expect(() => team.ensureRoom("u-checker", course(7))).toThrow(/needs 5 of 5/);
    expect(() => team.ensureRoom("u-checker", { type: "Video" })).not.toThrow();
  });
});

describe("review queue, lesson ticks and follower sources (2026-12-15)", () => {
  it("orders queues urgent first, then oldest", () => {
    const items = [
      { id: "new", submittedAt: "2026-12-10" },
      { id: "old", submittedAt: "2026-12-01" },
      { id: "hot", submittedAt: "2026-12-12", urgent: true },
      { id: "assigned", submittedAt: "2026-11-01", assignedAt: "2026-12-05" },
    ];
    expect(items.toSorted(queueOrder).map((i) => i.id)).toEqual(["hot", "old", "assigned", "new"]);
  });

  it("lets the assigned Checker tick course lessons, and the Admin mark work urgent", async () => {
    expect(reviewProgressOf(review.getSubmission("sub-103"))).toEqual({ reviewed: 0, total: 2 });
    await expect(review.markLesson("sub-103", "c-farah", "0:0", true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(review.markLesson("sub-103", "u-checker", "0:5", true)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(review.markLesson("sub-104", "u-checker", "0:0", true)).rejects.toMatchObject({ code: "INVALID_STATE" }); // a video
    await review.markLesson("sub-103", "u-checker", "0:1", true);
    await review.markLesson("sub-103", "u-checker", "0:1", true);
    expect(reviewProgressOf(review.getSubmission("sub-103"))).toEqual({ reviewed: 1, total: 2 });
    await review.markLesson("sub-103", "u-checker", "0:1", false);
    expect(review.getSubmission("sub-103").reviewedLessons).toEqual([]);

    await review.setUrgent("sub-101", true);
    expect(review.getSubmission("sub-101").urgent).toBe(true);
    await expect(review.setUrgent("sub-107", true)).rejects.toMatchObject({ code: "INVALID_STATE" }); // already published
    await review.forwardToChecker("sub-101", "c-farah");
    expect(review.getSubmission("sub-101")).toMatchObject({ status: "WithChecker", urgent: true, reviewedLessons: [] });
    expect(review.getSubmission("sub-101").assignedAt).toBeTruthy();
  });

  it("records which content a learner followed from", async () => {
    await engage.follows.toggle({ id: "u-student", roles: ["student"] }, "t-alan-smith", { from: "complete-python-masterclass" });
    await engage.follows.toggle({ id: "u-checker", roles: ["student", "checker"] }, "t-alan-smith", { from: "not-a-course" });
    expect(engage.follows.sources("t-alan-smith")).toEqual([
      { contentId: "complete-python-masterclass", title: "Complete Python Masterclass for Beginners", type: "Course", followers: 1 },
      { contentId: null, title: null, type: null, followers: 1 },
    ]);
    const tutor = { id: "u-tutor", tutorId: "t-alan-smith", roles: ["student", "tutor"] };
    expect((await engage.follows.mine(tutor)).bySource).toHaveLength(2);
  });
});
