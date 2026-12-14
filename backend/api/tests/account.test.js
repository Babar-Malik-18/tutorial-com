import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword, sha256 } from "../src/lib/security.js";
import { AuthToken, ChatMessage, Content, Enrollment, Session, User } from "../src/models/index.js";
import { TEST_UPLOAD_DIR } from "./helpers.js";
import { createDevMailer, renderMessage } from "../src/lib/mailer.js";

const PASSWORD = "Strong#Pass123";
let mongod;
let app;
const mailer = createDevMailer();
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), UPLOAD_DIR: TEST_UPLOAD_DIR }), mailer, logger: { error: () => {} } });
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
async function signIn(email) {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);
  let csrf = cookieValue(res, "csrf");
  const call = (method, path, body) => agent[method](`/api/v1${path}`).set("x-csrf-token", csrf).send(body ?? {});
  return {
    get: (p) => agent.get(`/api/v1${p}`),
    post: async (p, b) => {
      const r = await call("post", p, b);
      csrf = cookieValue(r, "csrf") ?? csrf; // a fresh session brings a fresh CSRF token
      return r;
    },
    del: (p, b) => call("delete", p, b),
  };
}

describe("sessions (M1-FE-5)", () => {
  it("signing out everywhere ends other devices at once and keeps this one signed in", async () => {
    await makeUser("ann@example.com", ["student"]);
    const laptop = await signIn("ann@example.com");
    const phone = await signIn("ann@example.com");
    await phone.get("/auth/me").expect(200);
    expect((await laptop.post("/auth/logout-all")).status).toBe(200);
    expect(await Session.countDocuments({ revokedAt: null })).toBe(1); // only this device's new session
    await phone.get("/auth/me").expect(401); // the phone's access token stops working immediately
    await laptop.get("/auth/me").expect(200);
    await phone.post("/auth/refresh").then((r) => expect(r.status).toBe(401)); // and it cannot renew it
  });

  it("changing the password ends other devices at once", async () => {
    await makeUser("ann@example.com", ["student"]);
    const laptop = await signIn("ann@example.com");
    const phone = await signIn("ann@example.com");
    expect((await laptop.post("/auth/change-password/code", { currentPassword: PASSWORD })).status).toBe(200);
    const code = mailer.outbox.find((m) => m.kind === "password-change").code;
    expect((await laptop.post("/auth/change-password", { currentPassword: PASSWORD, newPassword: "Another#Pass456", code })).status).toBe(200);
    await phone.get("/auth/me").expect(401);
    await laptop.get("/auth/me").expect(200);
  });
  it("resetting the password by email ends every signed-in device at once", async () => {
    const ann = await makeUser("ann@example.com", ["student"]);
    const laptop = await signIn("ann@example.com");
    await laptop.get("/auth/me").expect(200);
    const token = "reset-token-0123456789";
    await AuthToken.create({ type: "reset", userId: ann._id, hash: sha256(`reset:${token}`), expiresAt: new Date(Date.now() + 60_000) });
    await request(app).post("/api/v1/auth/reset-password").send({ token, password: "Another#Pass456" }).expect(200);
    await laptop.get("/auth/me").expect(401); // the old access token stops working immediately
    expect((await laptop.post("/auth/refresh")).status).toBe(401); // and it cannot be renewed
  });

  it("limits password guesses when deleting the account, even when they arrive together", async () => {
    await makeUser("ann@example.com", ["student"]);
    const ann = await signIn("ann@example.com");
    const guesses = await Promise.all(Array.from({ length: 8 }, () => ann.del("/account", { password: "wrong-guess" })));
    expect(guesses.filter((r) => r.status === 400).length).toBeLessThanOrEqual(5);
    expect((await ann.del("/account", { password: PASSWORD })).status).toBe(429); // locked, even with the right password
    expect(await User.countDocuments()).toBe(1);
  });
});

describe("changing the account email (M2-FE-4)", () => {
  it("needs the password and a code sent to the new address; then signs out other devices and tells the old address", async () => {
    await makeUser("ann@example.com", ["student"]);
    await makeUser("taken@example.com", ["student"]);
    const laptop = await signIn("ann@example.com");
    const phone = await signIn("ann@example.com");
    mailer.outbox.length = 0;

    let r = await laptop.post("/auth/change-email", { newEmail: "taken@example.com", password: PASSWORD });
    expect(r.body.error.details.newEmail).toMatch(/Another account/);
    r = await laptop.post("/auth/change-email", { newEmail: "new@example.com", password: "wrong" });
    expect(r.body.error.details.password).toMatch(/not your password/);
    expect(mailer.outbox).toHaveLength(0);

    r = await laptop.post("/auth/change-email", { newEmail: "New@Example.com", password: PASSWORD });
    expect(r.status).toBe(200);
    expect(r.body.data.pendingEmail).toBe("new@example.com");
    expect((await laptop.get("/auth/change-email")).body.data.pendingEmail).toBe("new@example.com");
    const sent = mailer.outbox.find((m) => m.kind === "email-change");
    expect(sent.to).toBe("new@example.com");
    expect(renderMessage(sent, "http://localhost:3000").html).toContain(sent.code);

    expect((await laptop.post("/auth/change-email/confirm", { code: sent.code === "000000" ? "111111" : "000000" })).body.error.message).toMatch(/incorrect/);
    r = await laptop.post("/auth/change-email/confirm", { code: sent.code });
    expect(r.status).toBe(200);
    expect(r.body.data.user.email).toBe("new@example.com");
    expect((await User.findOne({ email: "new@example.com" })).emailVerified).toBe(true);
    expect(mailer.outbox.find((m) => m.kind === "email-changed")).toMatchObject({ to: "ann@example.com", newEmail: "new@example.com" });
    await phone.get("/auth/me").expect(401); // other devices are signed out at once
    expect((await laptop.get("/auth/me")).body.data.user.email).toBe("new@example.com");
    await request(app).post("/api/v1/auth/login").send({ email: "ann@example.com", password: PASSWORD }).expect(401);
    await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
  });

  it("the old address can undo the change: the email is restored, everyone is signed out and a reset link is sent", async () => {
    await makeUser("ann@example.com", ["student"]);
    const thief = await signIn("ann@example.com");
    mailer.outbox.length = 0;
    await thief.post("/auth/change-email", { newEmail: "thief@example.com", password: PASSWORD });
    await thief.post("/auth/change-email/confirm", { code: mailer.outbox.find((m) => m.kind === "email-change").code });
    const notice = mailer.outbox.find((m) => m.kind === "email-changed");
    expect(notice.to).toBe("ann@example.com");
    expect(renderMessage(notice, "http://localhost:3000").text).toContain("/revert-email?token=");

    const r = await request(app).post("/api/v1/auth/revert-email").send({ token: notice.token }).expect(200);
    expect(r.body.data.email).toBe("ann@example.com");
    await thief.get("/auth/me").expect(401);
    expect(mailer.outbox.find((m) => m.kind === "reset")).toMatchObject({ to: "ann@example.com" });
    await request(app).post("/api/v1/auth/revert-email").send({ token: notice.token }).expect(400); // single use
  });

  it("an intruder cannot block the owner's undo link: by squatting the old address or by changing the email again", async () => {
    await makeUser("ann@example.com", ["student"]);
    const thief = await signIn("ann@example.com");
    const change = async (to) => {
      mailer.outbox.length = 0;
      await thief.post("/auth/change-email", { newEmail: to, password: PASSWORD });
      await thief.post("/auth/change-email/confirm", { code: mailer.outbox.find((m) => m.kind === "email-change").code });
      return mailer.outbox.find((m) => m.kind === "email-changed").token;
    };
    const ownerLink = await change("thief@example.com");
    // The old address is reserved: nobody can register it while the undo link is valid.
    const signup = await request(app).post("/api/v1/auth/register").send({ name: "Squatter", email: "ann@example.com", password: "Squat#Pass123" });
    expect(signup.status).toBe(409);
    // A second change and its own undo link do not cancel the owner's older link.
    const thiefLink = await change("thief2@example.com");
    await request(app).post("/api/v1/auth/revert-email").send({ token: thiefLink }).expect(200);
    const r = await request(app).post("/api/v1/auth/revert-email").send({ token: ownerLink }).expect(200);
    expect(r.body.data.email).toBe("ann@example.com");
    // The password was replaced: only the reset link mailed to the restored address gives access again.
    await request(app).post("/api/v1/auth/login").send({ email: "ann@example.com", password: PASSWORD }).expect(401);
  });

  it("limits email-change codes per hour, even when requested together", async () => {
    await makeUser("ann@example.com", ["student"]);
    const ann = await signIn("ann@example.com");
    mailer.outbox.length = 0;
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => ann.post("/auth/change-email", { newEmail: `n${i}@example.com`, password: PASSWORD })));
    expect(results.filter((x) => x.status === 200).length).toBeLessThanOrEqual(5);
    expect(mailer.outbox.filter((m) => m.kind === "email-change").length).toBeLessThanOrEqual(5);
  });

  it("a code is single-use, can be cancelled, and expires with too many wrong guesses", async () => {
    await makeUser("ann@example.com", ["student"]);
    const ann = await signIn("ann@example.com");
    mailer.outbox.length = 0;
    await ann.post("/auth/change-email", { newEmail: "new@example.com", password: PASSWORD });
    await ann.del("/auth/change-email").then((r) => expect(r.status).toBe(200));
    const code = mailer.outbox[0].code;
    expect((await ann.post("/auth/change-email/confirm", { code })).status).toBe(400);
    await ann.post("/auth/change-email", { newEmail: "new@example.com", password: PASSWORD });
    const fresh = mailer.outbox[0].code;
    const wrong = fresh === "999999" ? "888888" : "999999";
    for (let i = 0; i < 5; i += 1) await ann.post("/auth/change-email/confirm", { code: wrong });
    expect((await ann.post("/auth/change-email/confirm", { code: fresh })).status).toBe(400); // spent after five wrong guesses
    expect((await User.findOne({ email: "ann@example.com" })).email).toBe("ann@example.com");
  });
});

describe("account deletion (G12)", () => {
  it("needs the password, then deletes the account and its personal data", async () => {
    const ann = await makeUser("ann@example.com", ["student"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"]);
    const course = await Content.create({ ownerId: tutor._id, tutorId: "t-x", type: "Course", title: "Python", description: "x", categoryId: "python", status: "Published", enrolledCount: 1, sections: [] });
    await Enrollment.create({ userId: ann._id, courseId: course._id });
    await ChatMessage.create({ userId: ann._id, courseId: String(course._id), lessonId: "l-1", role: "user", text: "Hi" });
    const agent = await signIn("ann@example.com");

    expect((await agent.del("/account", { password: "wrong" }).expect(400)).body.error.details.password).toBe("That is not your password.");
    await agent.del("/account", { password: PASSWORD }).expect(200);
    expect(await User.countDocuments({ email: "ann@example.com" })).toBe(0);
    expect(await Enrollment.countDocuments()).toBe(0);
    expect(await ChatMessage.countDocuments()).toBe(0);
    expect((await Content.findById(course._id)).enrolledCount).toBe(0);
    await request(app).post("/api/v1/auth/login").send({ email: "ann@example.com", password: PASSWORD }).expect(401);
  });

  it("refuses staff accounts and Tutors with published content, with the reason", async () => {
    await makeUser("admin@example.com", ["admin"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"]);
    await Content.create({ ownerId: tutor._id, tutorId: "t-x", type: "Video", title: "Loops", description: "x", categoryId: "python", status: "Published" });
    expect((await (await signIn("admin@example.com")).del("/account", { password: PASSWORD }).expect(403)).body.error.code).toBe("FORBIDDEN");
    expect((await (await signIn("tutor@example.com")).del("/account", { password: PASSWORD }).expect(409)).body.error.code).toBe("HAS_CONTENT");
    expect(await User.countDocuments()).toBe(2);
  });
});

describe("AskTutor conversations list (M6-FE-8)", () => {
  it("lists only the signed-in student's conversations, newest first, with lesson titles", async () => {
    const ann = await makeUser("ann@example.com", ["student"]);
    const bob = await makeUser("bob@example.com", ["student"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"]);
    const video = await Content.create({ ownerId: tutor._id, tutorId: "t-x", type: "Video", title: "Closures", description: "x", categoryId: "javascript", status: "Published" });
    const course = await Content.create({ ownerId: tutor._id, tutorId: "t-x", type: "Course", title: "Python", description: "x", categoryId: "python", status: "Published", sections: [{ id: "s-1", title: "Start", lessons: [{ id: "l-1", title: "Variables" }] }] });
    const at = (s) => new Date(Date.UTC(2026, 0, 1, 0, 0, s));
    await ChatMessage.create({ userId: ann._id, courseId: String(course._id), lessonId: "l-1", role: "user", text: "What is a variable?", createdAt: at(1) });
    await ChatMessage.create({ userId: ann._id, courseId: String(video._id), lessonId: String(video._id), role: "user", text: "What is a closure?", createdAt: at(5) });
    await ChatMessage.create({ userId: bob._id, courseId: String(video._id), lessonId: String(video._id), role: "user", text: "Bob's question", createdAt: at(9) });
    const items = (await (await signIn("ann@example.com")).get("/asktutor/conversations").expect(200)).body.data.items;
    expect(items.map((i) => [i.type, i.lessonTitle, i.courseTitle, i.count])).toEqual([
      ["Video", "Closures", "Closures", 1],
      ["Course", "Variables", "Python", 1],
    ]);
    expect(items[0].messages[0].text).toBe("What is a closure?");
  });
});
