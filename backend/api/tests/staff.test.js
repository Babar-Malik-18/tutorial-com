import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { Content, User } from "../src/models/index.js";
import { createStaffAccount, promoteSuperAdmin } from "../src/bootstrap.js";
import { TEST_UPLOAD_DIR } from "./helpers.js";
import { createDevMailer } from "../src/lib/mailer.js";

const PASSWORD = "Strong#Pass123";
const NEW_PASSWORD = "Fresh#Pass456";
let mongod;
let app;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), UPLOAD_DIR: TEST_UPLOAD_DIR }), mailer: createDevMailer(), logger: { error: () => {} } });
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
});

const cookieValue = (res, name) => (res.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]).find((c) => c.startsWith(`${name}=`))?.split("=")[1];
const makeUser = async (email, roles, extra = {}) => User.create({ name: email.split("@")[0], email, passwordHash: await hashPassword(PASSWORD), emailVerified: true, roles, ...extra });
async function signIn(email, password = PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password });
  if (res.status !== 200) return { status: res.status, body: res.body };
  const csrf = cookieValue(res, "csrf");
  return {
    status: 200,
    user: res.body.data.user,
    get: (p) => agent.get(`/api/v1${p}`),
    post: (p, b) => agent.post(`/api/v1${p}`).set("x-csrf-token", csrf).send(b ?? {}),
    patch: (p, b) => agent.patch(`/api/v1${p}`).set("x-csrf-token", csrf).send(b ?? {}),
  };
}

describe("staff management by the super admin", () => {
  it("is for the super admin only", async () => {
    await makeUser("boss@example.com", ["admin"], { superAdmin: true });
    await makeUser("admin@example.com", ["admin"]);
    await makeUser("student@example.com", ["student"]);
    const boss = await signIn("boss@example.com");
    expect(boss.user.superAdmin).toBe(true);
    await boss.get("/admin/staff").expect(200);
    const admin = await signIn("admin@example.com");
    expect(admin.user.superAdmin).toBeUndefined();
    expect((await admin.get("/admin/staff").expect(403)).body.error.message).toMatch(/super admin/);
    await (await signIn("student@example.com")).get("/admin/staff").expect(403);
    await request(app).get("/api/v1/admin/staff").expect(401);
  });

  it("adds staff, edits role and salary, shows what they do, and sets a temporary password", async () => {
    await makeUser("boss@example.com", ["admin"], { superAdmin: true });
    const boss = await signIn("boss@example.com");
    const weak = await boss.post("/admin/staff", { name: "New Checker", email: "nc@example.com", role: "checker", password: "short" }).expect(400);
    expect(weak.body.error.details.password).toBeTruthy();
    const made = (await boss.post("/admin/staff", { name: "New Checker", email: "NC@example.com", role: "checker", password: PASSWORD, salaryMinor: 120000 }).expect(201)).body.data.member;
    expect(made).toMatchObject({ email: "nc@example.com", role: "checker", salaryMinor: 120000, stats: { assigned: 0, reviewed: 0 } });
    await boss.post("/admin/staff", { name: "Dup", email: "nc@example.com", role: "admin", password: PASSWORD }).expect(400);
    // The new checker can sign in and works
    const checker = await signIn("nc@example.com");
    await checker.get("/content").expect(200);
    // Edit: role to admin (signs them out), salary
    const edited = (await boss.patch(`/admin/staff/${made.id}`, { role: "admin", salaryMinor: 150000 }).expect(200)).body.data.member;
    expect(edited).toMatchObject({ role: "admin", salaryMinor: 150000 });
    await checker.get("/auth/me").expect(401);
    // Activity log shows what happened
    const log = (await boss.get(`/admin/staff/${made.id}/activity`).expect(200)).body.data.items.map((a) => a.text);
    expect(log).toContain("Staff account created by the super admin");
    // Temporary password
    await boss.post(`/admin/staff/${made.id}/password`, { password: NEW_PASSWORD }).expect(200);
    expect((await signIn("nc@example.com")).status).toBe(401);
    expect((await signIn("nc@example.com", NEW_PASSWORD)).status).toBe(200);
    const list = (await boss.get("/admin/staff").expect(200)).body.data.staff;
    expect(list.map((m) => m.role).sort()).toEqual(["admin", "superadmin"]);
  });

  it("removes staff (their reviews go back to the Admins) and restores them; the super admin can't be changed", async () => {
    const bossUser = await makeUser("boss@example.com", ["admin"], { superAdmin: true });
    const checkerUser = await makeUser("checker@example.com", ["checker"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const item = await Content.create({ type: "Video", ownerId: tutor._id, tutorId: "t-one", title: "Loops", status: "WithChecker", checkerId: checkerUser._id });
    const boss = await signIn("boss@example.com");
    const before = (await boss.get("/admin/staff").expect(200)).body.data.staff.find((m) => m.email === "checker@example.com");
    expect(before.stats.assigned).toBe(1);
    await boss.post(`/admin/staff/${checkerUser._id}/remove`, { reason: "Contract ended" }).expect(200);
    expect((await signIn("checker@example.com")).body.error.code).toBe("ACCOUNT_SUSPENDED");
    expect(await Content.findById(item._id)).toMatchObject({ status: "Submitted", checkerId: null });
    await boss.post(`/admin/staff/${checkerUser._id}/remove`, { reason: "Contract ended" }).expect(409);
    await boss.post(`/admin/staff/${checkerUser._id}/remove`, { reason: "short" }).expect(400); // a reason is required
    // An ordinary Admin can neither reactivate a removed staff member nor assign work to them.
    await makeUser("admin@example.com", ["admin"]);
    const admin = await signIn("admin@example.com");
    await admin.post(`/admin/users/${checkerUser._id}/reactivate`).expect(403);
    expect((await admin.get("/reviews/checkers").expect(200)).body.data.items).toEqual([]);
    await boss.post(`/admin/staff/${checkerUser._id}/restore`).expect(200);
    expect((await admin.get("/reviews/checkers").expect(200)).body.data.items.map((c) => c.name)).toEqual(["checker"]);
    expect((await signIn("checker@example.com")).status).toBe(200);
    await boss.post(`/admin/staff/${bossUser._id}/remove`, { reason: "Testing the guard" }).expect(403);
    await boss.patch(`/admin/staff/${bossUser._id}`, { role: "checker" }).expect(403);
    await boss.post(`/admin/staff/${tutor._id}/remove`, { reason: "Testing the guard" }).expect(404); // not staff
  });

  it("creates or promotes the super admin from the server only", async () => {
    const made = await createStaffAccount({ name: "Owner", email: "owner@example.com", role: "superadmin", password: PASSWORD });
    expect(made.role).toBe("superadmin");
    expect(await User.findOne({ email: "owner@example.com" })).toMatchObject({ superAdmin: true, roles: ["admin"] });
    await makeUser("admin@example.com", ["admin"]);
    // There is only ever one super admin.
    await expect(promoteSuperAdmin("Admin@example.com")).rejects.toThrow(/only one/);
    await expect(createStaffAccount({ name: "Second", email: "second@example.com", role: "superadmin", password: PASSWORD })).rejects.toThrow(/only one/);
    await User.deleteOne({ email: "owner@example.com" });
    expect(await promoteSuperAdmin("Admin@example.com")).toEqual({ email: "admin@example.com", changed: true });
    await makeUser("student@example.com", ["student"]);
    await expect(promoteSuperAdmin("student@example.com")).rejects.toThrow(/Only an Admin/);
  });
});
