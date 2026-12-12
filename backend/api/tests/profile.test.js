import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { User } from "../src/models/index.js";

const PASSWORD = "Strong#Pass123";
let mongod;
let app;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40) }), logger: { error: () => {} } });
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(() => mongoose.connection.db.dropDatabase());

const cookieValue = (res, name) => (res.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]).find((c) => c.startsWith(`${name}=`))?.split("=")[1];
async function makeUser(email, roles = ["student"], extra = {}) {
  return User.create({ name: "Test Person", email, passwordHash: await hashPassword(PASSWORD), emailVerified: true, roles, ...extra });
}
async function signIn(email) {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);
  const csrf = cookieValue(res, "csrf");
  return { agent, csrf, user: res.body.data.user };
}

describe("profile and settings (M2-FE-1…7)", () => {
  it("requires sign-in, and CSRF for changes", async () => {
    await request(app).get("/api/v1/profile").expect(401);
    await makeUser("a@example.com");
    const { agent } = await signIn("a@example.com");
    const res = await agent.put("/api/v1/profile").send({ name: "Ada Lovelace", headline: "", bio: "" }).expect(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("validates and saves name, headline and bio, and records activity", async () => {
    await makeUser("a@example.com");
    const { agent, csrf } = await signIn("a@example.com");
    const bad = await agent.put("/api/v1/profile").set("x-csrf-token", csrf).send({ name: "A", headline: "x".repeat(101), bio: "" }).expect(400);
    expect(Object.keys(bad.body.error.details)).toEqual(expect.arrayContaining(["name", "headline"]));
    const saved = await agent.put("/api/v1/profile").set("x-csrf-token", csrf).send({ name: "Ada Lovelace", headline: "Engineer", bio: "Hello" }).expect(200);
    expect(saved.body.data).toMatchObject({ name: "Ada Lovelace", headline: "Engineer", bio: "Hello" });
    expect((await agent.get("/api/v1/auth/me").expect(200)).body.data.user.name).toBe("Ada Lovelace");
    const activity = await agent.get("/api/v1/activity").expect(200);
    expect(activity.body.data.items.map((i) => i.text)).toContain("Updated profile");
  });

  it("accepts a small supported picture and rejects a wrong type or an oversized one", async () => {
    await makeUser("a@example.com");
    const { agent, csrf } = await signIn("a@example.com");
    const png = `data:image/png;base64,${Buffer.from("tiny").toString("base64")}`;
    await agent.put("/api/v1/profile/picture").set("x-csrf-token", csrf).send({ dataUrl: png }).expect(200);
    expect((await agent.get("/api/v1/profile").expect(200)).body.data.picture).toBe(png);
    await agent.put("/api/v1/profile/picture").set("x-csrf-token", csrf).send({ dataUrl: "data:image/gif;base64,AAAA" }).expect(400);
    const huge = `data:image/png;base64,${Buffer.alloc(1024 * 1024 + 10).toString("base64")}`;
    const big = await agent.put("/api/v1/profile/picture").set("x-csrf-token", csrf).send({ dataUrl: huge }).expect(400);
    expect(big.body.error.details.picture).toMatch(/1 MB/);
    await agent.delete("/api/v1/profile/picture").set("x-csrf-token", csrf).expect(200);
    expect((await agent.get("/api/v1/profile")).body.data.picture).toBeNull();
  });

  it("saves each settings section and rejects unsupported values", async () => {
    await makeUser("a@example.com");
    const { agent, csrf } = await signIn("a@example.com");
    const put = (section, body) => agent.put(`/api/v1/settings/${section}`).set("x-csrf-token", csrf).send(body);
    await put("preferences", { language: "ur", categories: ["python", "java"] }).expect(200);
    await put("preferences", { language: "xx", categories: [] }).expect(400);
    await put("preferences", { language: "en", categories: ["cooking"] }).expect(400);
    await put("privacy", { profileVisible: false, showLearning: true }).expect(200);
    await put("privacy", { profileVisible: false, extra: 1 }).expect(400);
    await put("notifications", { content: true, account: false, course: true }).expect(200);
    await put("unknown", {}).expect(400);
    const settings = (await agent.get("/api/v1/settings").expect(200)).body.data;
    expect(settings).toEqual({ preferences: { language: "ur", categories: ["python", "java"] }, privacy: { profileVisible: false, showLearning: true }, notifications: { content: true, account: false, course: true, email: true } });
  });

  it("hides private profiles from others but not from their owner (M2-FE-6)", async () => {
    const owner = await makeUser("owner@example.com", ["student"], { headline: "Hi", privacy: { profileVisible: false, showLearning: false } });
    await makeUser("other@example.com");
    const other = await signIn("other@example.com");
    expect((await other.agent.get(`/api/v1/profiles/${owner._id}`).expect(403)).body.error.code).toBe("FORBIDDEN");
    const mine = await signIn("owner@example.com");
    expect((await mine.agent.get(`/api/v1/profiles/${owner._id}`).expect(200)).body.data.headline).toBe("Hi");
    await other.agent.get(`/api/v1/profiles/${new mongoose.Types.ObjectId()}`).expect(404);
    await other.agent.get("/api/v1/profiles/not-an-id").expect(404);
  });

  it("lists only the signed-in user's notifications and marks them read", async () => {
    const a = await makeUser("a@example.com");
    const b = await makeUser("b@example.com");
    const { Notification } = await import("../src/models/index.js");
    await Notification.create([{ userId: a._id, category: "content", title: "For A" }, { userId: b._id, category: "content", title: "For B" }]);
    const { agent, csrf } = await signIn("a@example.com");
    const list = (await agent.get("/api/v1/notifications").expect(200)).body.data.items;
    expect(list.map((n) => n.title)).toEqual(["For A"]);
    const bId = String((await Notification.findOne({ userId: b._id }))._id);
    await agent.post(`/api/v1/notifications/${bId}/read`).set("x-csrf-token", csrf).expect(200);
    expect((await Notification.findById(bId)).readAt).toBeNull(); // cannot mark someone else's
    await agent.post("/api/v1/notifications/read-all").set("x-csrf-token", csrf).expect(200);
    expect((await agent.get("/api/v1/notifications")).body.data.items[0].readAt).not.toBeNull();
  });
});
