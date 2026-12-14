import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { Content, User } from "../src/models/index.js";
import { createStaffAccount } from "../src/bootstrap.js";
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

describe("staff management by the Admin", () => {
  it("is for Admins only; there is no super admin", async () => {
    await makeUser("admin@example.com", ["admin"]);
    await makeUser("checker@example.com", ["checker"]);
    await makeUser("student@example.com", ["student"]);
    const admin = await signIn("admin@example.com");
    expect(admin.user.superAdmin).toBeUndefined();
    await admin.get("/admin/staff").expect(200);
    await (await signIn("checker@example.com")).get("/admin/staff").expect(403);
    await (await signIn("student@example.com")).get("/admin/staff").expect(403);
    await request(app).get("/api/v1/admin/staff").expect(401);
  });

  it("adds Content Checkers, edits salary, shows what they do, and sets their password", async () => {
    await makeUser("admin@example.com", ["admin"]);
    const admin = await signIn("admin@example.com");
    const weak = await admin.post("/admin/staff", { name: "New Checker", email: "nc@example.com", password: "short" }).expect(400);
    expect(weak.body.error.details.password).toBeTruthy();
    const made = (await admin.post("/admin/staff", { name: "New Checker", email: "NC@example.com", password: PASSWORD, salaryMinor: 120000 }).expect(201)).body.data.member;
    expect(made).toMatchObject({ email: "nc@example.com", role: "checker", salaryMinor: 120000, stats: { assigned: 0, reviewed: 0 } });
    expect((await User.findById(made.id)).roles).toEqual(["checker"]);
    await admin.post("/admin/staff", { name: "Dup", email: "nc@example.com", password: PASSWORD }).expect(400);
    const checker = await signIn("nc@example.com");
    await checker.get("/content").expect(200);
    const edited = (await admin.patch(`/admin/staff/${made.id}`, { salaryMinor: 150000, role: "admin" }).expect(200)).body.data.member;
    expect(edited).toMatchObject({ role: "checker", salaryMinor: 150000 }); // the role can't be changed here
    const log = (await admin.get(`/admin/staff/${made.id}/activity`).expect(200)).body.data.items.map((a) => a.text);
    expect(log).toContain("Content Checker account created by an administrator");
    await admin.post(`/admin/staff/${made.id}/password`, { password: NEW_PASSWORD }).expect(200);
    expect((await signIn("nc@example.com")).status).toBe(401);
    expect((await signIn("nc@example.com", NEW_PASSWORD)).status).toBe(200);
    const list = (await admin.get("/admin/staff").expect(200)).body.data.staff;
    expect(list.map((m) => m.email)).toEqual(["nc@example.com"]); // Admin accounts are not listed
  });

  it("removes Checkers with a reason (their reviews go back to the Admins) and restores them; Admin accounts can't be changed", async () => {
    const adminUser = await makeUser("admin@example.com", ["admin"]);
    const otherAdmin = await makeUser("other@example.com", ["admin"]);
    const checkerUser = await makeUser("checker@example.com", ["checker"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const item = await Content.create({ type: "Video", ownerId: tutor._id, tutorId: "t-one", title: "Loops", status: "WithChecker", checkerId: checkerUser._id });
    const admin = await signIn("admin@example.com");
    const before = (await admin.get("/admin/staff").expect(200)).body.data.staff.find((m) => m.email === "checker@example.com");
    expect(before.stats.assigned).toBe(1);
    await admin.post(`/admin/staff/${checkerUser._id}/remove`, { reason: "short" }).expect(400); // a reason is required
    await admin.post(`/admin/staff/${checkerUser._id}/remove`, { reason: "Contract ended" }).expect(200);
    expect((await signIn("checker@example.com")).body.error.code).toBe("ACCOUNT_SUSPENDED");
    expect(await Content.findById(item._id)).toMatchObject({ status: "Submitted", checkerId: null });
    await admin.post(`/admin/staff/${checkerUser._id}/remove`, { reason: "Contract ended" }).expect(409);
    // Removed Checkers are restored on the Staff page, not from Users, and get no work meanwhile.
    await admin.post(`/admin/users/${checkerUser._id}/reactivate`).expect(403);
    expect((await admin.get("/reviews/checkers").expect(200)).body.data.items).toEqual([]);
    await admin.post(`/admin/staff/${checkerUser._id}/restore`).expect(200);
    expect((await admin.get("/reviews/checkers").expect(200)).body.data.items.map((c) => c.name)).toEqual(["checker"]);
    expect((await signIn("checker@example.com")).status).toBe(200);
    await admin.post(`/admin/staff/${otherAdmin._id}/remove`, { reason: "Testing the guard" }).expect(404);
    await admin.patch(`/admin/staff/${adminUser._id}`, { name: "Renamed" }).expect(404);
    await admin.post(`/admin/staff/${tutor._id}/remove`, { reason: "Testing the guard" }).expect(404); // not staff
  });

  it("creates the first Admin or a Checker from the server only", async () => {
    const made = await createStaffAccount({ name: "Owner", email: "owner@example.com", role: "admin", password: PASSWORD });
    expect(made.role).toBe("admin");
    expect(await User.findOne({ email: "owner@example.com" })).toMatchObject({ roles: ["admin"], emailVerified: true });
    await expect(createStaffAccount({ name: "Boss", email: "boss@example.com", role: "superadmin", password: PASSWORD })).rejects.toThrow(/Invalid input/);
    await expect(createStaffAccount({ name: "Owner", email: "owner@example.com", role: "admin", password: PASSWORD })).rejects.toThrow(/already exists/);
  });
});
