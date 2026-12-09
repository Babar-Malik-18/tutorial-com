import { describe, expect, it } from "vitest";
import { engage } from "@/lib/api/mock";

const alice = { id: "u-a", name: "Alice", roles: ["student"] };
const bob = { id: "u-b", name: "Bob", roles: ["student"] };
const admin = { id: "u-admin", name: "Admin", roles: ["admin"] };
const entry = (n) => ({ courseId: "c", lessonId: `l${n}`, lessonTitle: `Lesson ${n}`, courseTitle: "Course" });

describe("watch history (M4-FE-4, M8-FE-7)", () => {
  it("records most recent first without duplicates and keeps each user's history private", () => {
    engage.history.record("u-a", entry(1));
    engage.history.record("u-a", entry(2));
    engage.history.record("u-a", entry(1));
    expect(engage.history.list("u-a").map((h) => h.lessonId)).toEqual(["l1", "l2"]);
    expect(engage.history.list("u-b")).toHaveLength(0);
  });

  it("caps history at 50 entries and ignores a missing user", () => {
    for (let i = 0; i < 60; i += 1) engage.history.record("u-a", entry(i));
    expect(engage.history.list("u-a")).toHaveLength(50);
    expect(() => engage.history.record(null, entry(1))).not.toThrow();
  });
});

describe("likes and comments (M4-FE-2)", () => {
  it("toggles a like for the signed-in user", async () => {
    await engage.likes.toggle(alice, "l1");
    expect(engage.likes.isLiked("u-a", "l1")).toBe(true);
    await engage.likes.toggle(alice, "l1");
    expect(engage.likes.isLiked("u-a", "l1")).toBe(false);
    await expect(engage.likes.toggle(null, "l1")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("rejects empty and over-long comments, and lets only the author or an Admin delete", async () => {
    await expect(engage.comments.add(alice, "l1", "   ")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(engage.comments.add(alice, "l1", "x".repeat(501))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await engage.comments.add(alice, "l1", "Great lesson");
    const [comment] = engage.comments.list("l1");
    await expect(engage.comments.remove(bob, "l1", comment.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await engage.comments.remove(admin, "l1", comment.id);
    expect(engage.comments.list("l1")).toHaveLength(0);
  });
});

describe("playlists (M4-FE-3)", () => {
  it("always offers Watch later, saves once, and rejects invalid playlists and duplicate names", async () => {
    const [watchLater] = engage.playlists.list("u-a");
    expect(watchLater.name).toBe("Watch later");
    await engage.playlists.addItem(alice, watchLater.id, entry(1));
    expect(engage.playlists.list("u-a")[0].items).toHaveLength(1);
    await expect(engage.playlists.addItem(alice, watchLater.id, entry(1))).rejects.toMatchObject({ code: "INVALID_STATE" });
    await expect(engage.playlists.addItem(alice, "nope", entry(2))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await engage.playlists.create(alice, "Python basics");
    await expect(engage.playlists.create(alice, "python BASICS")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(engage.playlists.create(alice, " ")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(engage.playlists.list("u-b")).toHaveLength(1); // other users are unaffected
  });
});
