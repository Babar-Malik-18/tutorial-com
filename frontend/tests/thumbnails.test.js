import { describe, expect, it } from "vitest";
import { httpUploads } from "@/lib/api/http/uploads";
import { uploads as mockUploads } from "@/lib/api/mock";
import { canMakeThumbnails } from "@/lib/image";

describe("thumbnail sources (M3-FE-1, M8-FE-1)", () => {
  it("published catalogue items load publicly; drafts load through the signed-in media route", () => {
    expect(httpUploads.thumbnailSrc({ thumbnailId: "a".repeat(24) })).toMatch(/\/thumbnails\/a{24}$/);
    expect(httpUploads.thumbnailSrc({ thumbnail: { uploadId: "b".repeat(24) }, status: "Published" })).toMatch(/\/thumbnails\/b{24}$/);
    expect(httpUploads.thumbnailSrc({ thumbnail: { uploadId: "c".repeat(24) }, status: "Draft" })).toMatch(/\/media\/c{24}$/);
    expect(httpUploads.thumbnailSrc({ title: "No thumbnail" })).toBeNull();
    expect(httpUploads.thumbnailSrc(null)).toBeNull();
  });

  it("the demo uses the copy kept in the browser", () => {
    expect(mockUploads.thumbnailSrc({ thumbnail: { uploadId: "mock-thumb-1", url: "data:image/jpeg;base64,AAAA" } })).toBe("data:image/jpeg;base64,AAAA");
    expect(mockUploads.thumbnailSrc({})).toBeNull();
  });

  it("does not try to draw thumbnails without a real canvas", () => {
    expect(canMakeThumbnails()).toBe(false);
  });
});
