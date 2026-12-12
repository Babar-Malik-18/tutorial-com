import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { createCloudinaryStorage } from "../src/lib/cloudinaryStorage.js";
import { createStorage } from "../src/lib/storage.js";

/** Cloudinary storage (SI-06, D11) without the network: a fake fetch records what would be requested. */
const KEY = "0f8fad5b-d9cb-469f-a165-70867728950e.mp4";
const BASE = { NODE_ENV: "test", JWT_SECRET: "x".repeat(40) };
const CREDS = { CLOUDINARY_CLOUD_NAME: "demo-cloud", CLOUDINARY_API_KEY: "123456", CLOUDINARY_API_SECRET: "not-a-real-secret" };

function fakeFetch(respond) {
  const calls = [];
  const impl = async (url, init = {}) => {
    calls.push({ url, init });
    return respond(url, init);
  };
  return { calls, impl };
}

const storageWith = (respond) => {
  const fake = fakeFetch(respond);
  return { fake, storage: createCloudinaryStorage({ cloudName: "demo-cloud", apiKey: "123456", apiSecret: "not-a-real-secret", fetchImpl: fake.impl }) };
};

describe("Cloudinary storage (D11)", () => {
  it("is used only when all three settings are present; a partial set is refused at startup", () => {
    expect(createStorage(loadConfig(BASE)).kind).toBe("local");
    expect(createStorage(loadConfig({ ...BASE, ...CREDS })).kind).toBe("cloudinary");
    expect(() => loadConfig({ ...BASE, CLOUDINARY_CLOUD_NAME: "demo-cloud" })).toThrow(/together/);
    expect(() => loadConfig({ ...BASE, ...CREDS, CLOUDINARY_FOLDER: "../other" })).toThrow(/CLOUDINARY_FOLDER/);
  });

  it("fetches private files through signed, authenticated URLs that do not contain the secret", async () => {
    const { fake, storage } = storageWith(() => new Response(null, { status: 200, headers: { "content-length": "1234" } }));
    expect(await storage.size(KEY)).toBe(1234);
    expect(await storage.size(KEY)).toBe(1234); // known sizes are not fetched again
    expect(fake.calls).toHaveLength(1);
    const { url, init } = fake.calls[0];
    expect(init.method).toBe("HEAD");
    expect(url).toMatch(/^https:\/\/res\.cloudinary\.com\/demo-cloud\/video\/authenticated\/s--[\w-]{8}--\/v1\/tutorial-com\/0f8fad5b-d9cb-469f-a165-70867728950e\.mp4$/);
    expect(url).not.toContain("not-a-real-secret");
  });

  it("subtitles are raw assets that keep their extension in the public id", async () => {
    const { fake, storage } = storageWith(() => new Response("WEBVTT", { status: 206 }));
    expect((await storage.head("0f8fad5b-d9cb-469f-a165-70867728950e.vtt", 6)).toString()).toBe("WEBVTT");
    expect(fake.calls[0].url).toMatch(/\/raw\/authenticated\/s--[\w-]{8}--\/v1\/tutorial-com\/0f8fad5b-d9cb-469f-a165-70867728950e\.vtt$/);
    expect(fake.calls[0].init.headers.Range).toBe("bytes=0-5");
  });

  it("streams a requested range, and refuses a full file when a later part was asked for", async () => {
    const { fake, storage } = storageWith((_url, init) => new Response("abcdef", { status: init.headers.Range === "bytes=10-15" ? 206 : 200 }));
    const chunks = [];
    for await (const chunk of storage.read(KEY, { start: 10, end: 15 })) chunks.push(chunk);
    expect(Buffer.concat(chunks).toString()).toBe("abcdef");
    expect(fake.calls[0].init.headers.Range).toBe("bytes=10-15");
    await expect(async () => {
      for await (const chunk of storage.read(KEY, { start: 20, end: 25 })) chunks.push(chunk);
    }).rejects.toMatchObject({ code: "STORAGE_UNAVAILABLE" });
  });

  it("maps a missing file to 404 and rejects keys the API did not generate", async () => {
    const { storage } = storageWith(() => new Response("", { status: 404 }));
    await expect(storage.size(KEY)).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    await expect(storage.size("../../etc/passwd")).rejects.toThrow(/Invalid storage key/);
  });
});
