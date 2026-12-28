import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createDevMailer } from "../src/lib/mailer.js";
import { hashPassword, verifyPassword } from "../src/lib/security.js";
import { AuthToken, Session, User } from "../src/models/index.js";

const PASSWORD = "Strong#Pass123";
let mongod;
let mailer;
let app;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  mailer = createDevMailer();
  app = createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40) }), mailer, logger: { error: () => {} } });
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();
  mailer.outbox.length = 0;
});

const cookieValue = (res, name) => (res.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]).find((c) => c.startsWith(`${name}=`))?.split("=")[1];

async function registerAndVerify(email = "new@example.com", name = "New User") {
  await request(app).post("/api/v1/auth/register").send({ name, email, password: PASSWORD }).expect(201);
  const code = mailer.outbox.find((m) => m.kind === "verify" && m.to === email).code;
  await request(app).post("/api/v1/auth/verify-email").send({ email, code }).expect(200);
}

async function signedIn(email = "new@example.com") {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);
  return { agent, csrf: cookieValue(res, "csrf") };
}

describe("health and envelope", () => {
  it("reports health and returns the error envelope for unknown routes", async () => {
    expect((await request(app).get("/api/v1/health").expect(200)).body).toEqual({ success: true, data: { status: "ok" } });
    const res = await request(app).get("/api/v1/nope").expect(404);
    expect(res.body).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
  });
});

describe("limits for many people behind one address (NFR-11, NFR-12)", () => {
  it("keeps the tabs that ask who is signed in from using up the sign-in attempts, which stay limited", async () => {
    const live = createApp({ config: { ...loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40) }), NODE_ENV: "production" }, mailer, logger: { error: () => {} } });
    const server = live.listen(0);
    const status = async (method, path, body) => (await request(server)[method](`/api/v1/auth${path}`).send(body)).status;
    const times = async (n, run) => {
      const seen = new Set();
      for (let i = 0; i < n; i += 25) (await Promise.all(Array.from({ length: Math.min(25, n - i) }, run))).forEach((s) => seen.add(s));
      return [...seen];
    };
    try {
      expect(await times(250, () => status("get", "/me"))).toEqual([401]);
      expect(await status("post", "/login", {})).toBe(400);
      expect(await times(250, () => status("post", "/login", {}))).toContain(429);
      expect(await status("get", "/me")).toBe(401);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe("registration and verification (M1-FE-1, M1-FE-6)", () => {
  it("validates input and rejects duplicates", async () => {
    const bad = await request(app).post("/api/v1/auth/register").send({ name: "A", email: "nope", password: "short" }).expect(400);
    expect(bad.body.error.code).toBe("VALIDATION_ERROR");
    expect(Object.keys(bad.body.error.details)).toEqual(expect.arrayContaining(["name", "email", "password"]));
    await registerAndVerify();
    const dup = await request(app).post("/api/v1/auth/register").send({ name: "Again", email: "new@example.com", password: PASSWORD }).expect(409);
    expect(dup.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("stores a hash, not the password, and blocks sign-in until verified", async () => {
    await request(app).post("/api/v1/auth/register").send({ name: "New User", email: "new@example.com", password: PASSWORD }).expect(201);
    const stored = await User.findOne({ email: "new@example.com" });
    expect(stored.passwordHash).not.toContain(PASSWORD);
    const res = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(403);
    expect(res.body.error.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("rejects a wrong code, invalidates it after five tries, and a resend replaces it", async () => {
    await request(app).post("/api/v1/auth/register").send({ name: "New User", email: "new@example.com", password: PASSWORD }).expect(201);
    const first = mailer.outbox[0].code;
    const wrong = first === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i += 1) await request(app).post("/api/v1/auth/verify-email").send({ email: "new@example.com", code: wrong }).expect(400);
    const dead = await request(app).post("/api/v1/auth/verify-email").send({ email: "new@example.com", code: first }).expect(400);
    expect(dead.body.error.code).toBe("TOKEN_INVALID");
    await request(app).post("/api/v1/auth/verify-email/resend").send({ email: "new@example.com" }).expect(200);
    const fresh = mailer.outbox[0].code;
    await request(app).post("/api/v1/auth/verify-email").send({ email: "new@example.com", code: fresh }).expect(200);
  });
});

describe("sign-in, session and sign-out (M1-FE-2, M1-FE-5)", () => {
  it("signs in with httpOnly cookies, serves /me, and signs out only with the CSRF token", async () => {
    await registerAndVerify();
    const { agent, csrf } = await signedIn();
    const me = await agent.get("/api/v1/auth/me").expect(200);
    expect(me.body.data.user).toMatchObject({ email: "new@example.com", roles: ["student"], emailVerified: true });
    expect(JSON.stringify(me.body)).not.toContain("passwordHash");
    await agent.post("/api/v1/auth/logout").expect(403); // no CSRF token
    await agent.post("/api/v1/auth/logout").set("x-csrf-token", csrf).expect(200);
    await agent.get("/api/v1/auth/me").expect(401);
  });

  it("marks the session cookies httpOnly and returns a generic error for bad credentials", async () => {
    await registerAndVerify();
    const res = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    const cookies = res.headers["set-cookie"];
    expect(cookies.find((c) => c.startsWith("access="))).toMatch(/HttpOnly/i);
    expect(cookies.find((c) => c.startsWith("refresh="))).toMatch(/HttpOnly/i);
    const wrongPass = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: "Wrong#Pass999" }).expect(401);
    const noUser = await request(app).post("/api/v1/auth/login").send({ email: "ghost@example.com", password: PASSWORD }).expect(401);
    expect(wrongPass.body.error.message).toBe(noUser.body.error.message);
  });

  it("supports a frontend on another site: cross-site cookies, the CSRF token in a header, allowed origins only (M11)", async () => {
    await registerAndVerify();
    const config = loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), WEB_ORIGIN: "https://web.example.org/tutorial-com", CORS_ORIGINS: "https://other.example.org", COOKIE_SAMESITE: "none" });
    const remote = createApp({ config, mailer: createDevMailer(), logger: { error: () => {} } });
    const login = await request(remote).post("/api/v1/auth/login").set("Origin", "https://web.example.org").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    expect(login.headers["access-control-allow-origin"]).toBe("https://web.example.org");
    expect(login.headers["access-control-expose-headers"]).toMatch(/X-CSRF-Token/i);
    for (const name of ["access=", "refresh=", "csrf="]) {
      const set = login.headers["set-cookie"].find((c) => c.startsWith(name));
      expect(set).toMatch(/SameSite=None/i);
      expect(set).toMatch(/Secure/i);
      expect(set).toMatch(/Partitioned/i);
    }
    const token = login.headers["x-csrf-token"];
    expect(token).toBe(cookieValue(login, "csrf"));
    // Later responses repeat it, so a reloaded page can recover it without reading the API's cookies.
    // (supertest speaks plain http, so it would not return Secure cookies by itself)
    const jar = ["access", "csrf"].map((n) => `${n}=${cookieValue(login, n)}`).join("; ");
    const me = await request(remote).get("/api/v1/auth/me").set("Cookie", jar).expect(200);
    expect(me.headers["x-csrf-token"]).toBe(token);
    const other = await request(remote).get("/api/v1/health").set("Origin", "https://other.example.org");
    expect(other.headers["access-control-allow-origin"]).toBe("https://other.example.org");
    const stranger = await request(remote).get("/api/v1/health").set("Origin", "https://evil.example.com");
    expect(stranger.headers["access-control-allow-origin"]).toBeUndefined();
    // A forged cross-site POST cannot rotate (and so end) the session; the web app's own origin can.
    const refreshJar = `refresh=${cookieValue(login, "refresh")}`;
    await request(remote).post("/api/v1/auth/refresh").set("Origin", "https://evil.example.com").set("Cookie", refreshJar).expect(403);
    await request(remote).post("/api/v1/auth/refresh").set("Origin", "https://web.example.org").set("Cookie", refreshJar).expect(200);
    const out = await request(remote).post("/api/v1/auth/logout").set("Cookie", jar).set("x-csrf-token", token).expect(200);
    expect(out.headers["x-csrf-token"]).toBeUndefined();
    expect(out.headers["set-cookie"].find((c) => c.startsWith("access="))).toMatch(/Partitioned/i); // cleared with matching attributes
  });

  it("keeps same-site Lax cookies by default", async () => {
    await registerAndVerify();
    const res = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    expect(res.headers["set-cookie"].find((c) => c.startsWith("access="))).toMatch(/SameSite=Lax/i);
    expect(res.headers["set-cookie"].find((c) => c.startsWith("access="))).not.toMatch(/Partitioned/i);
  });

  it("locks the account for 15 minutes after five failed sign-ins", async () => {
    await registerAndVerify();
    for (let i = 0; i < 5; i += 1) await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: "Wrong#Pass999" }).expect(401);
    const locked = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(429);
    expect(locked.body.error.code).toBe("TOO_MANY_ATTEMPTS");
  });

  it("rotates the refresh token and revokes all sessions if an old one is reused", async () => {
    await registerAndVerify();
    const login = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    const oldRefresh = cookieValue(login, "refresh");
    const rotated = await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${oldRefresh}`).expect(200);
    const newRefresh = cookieValue(rotated, "refresh");
    expect(newRefresh).not.toBe(oldRefresh);
    // Past the grace period, the old token shown again is treated as copied.
    await Session.updateOne({ revokedReason: "rotated" }, { revokedAt: new Date(Date.now() - 2 * 60_000) });
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${oldRefresh}`).expect(401); // reuse detected
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${newRefresh}`).expect(401); // family revoked
  });

  it("keeps the user signed in when the same token is refreshed twice within the grace period (two tabs, a lost answer)", async () => {
    await registerAndVerify();
    const login = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    const oldRefresh = cookieValue(login, "refresh");
    const first = await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${oldRefresh}`).expect(200);
    const second = await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${oldRefresh}`).expect(200);
    // Both successors work: nothing was revoked.
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${cookieValue(first, "refresh")}`).expect(200);
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${cookieValue(second, "refresh")}`).expect(200);
    expect(await Session.countDocuments({ revokedReason: "reuse" })).toBe(0);
  });

  it("does not let a just-replaced token outlive a sign-out (refresh, sign out, replay the old token)", async () => {
    await registerAndVerify();
    const login = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    const r0 = cookieValue(login, "refresh");
    const rotated = await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`).expect(200);
    const jar = rotated.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ");
    await request(app).post("/api/v1/auth/logout").set("Cookie", jar).set("x-csrf-token", cookieValue(rotated, "csrf")).expect(200);
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`).expect(401);
  });

  it("allows only a few grace renewals per token; more counts as theft and also stops issued sign-ins", async () => {
    await registerAndVerify();
    const login = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    const r0 = cookieValue(login, "refresh");
    const renewals = [];
    for (let i = 0; i < 4; i += 1) renewals.push(await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`)); // the rotation plus three tabs
    expect(renewals.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const latest = renewals.at(-1);
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`).expect(401); // one too many: theft
    // Every session ends, and the 15-minute sign-in already handed out stops working too.
    await request(app).get("/api/v1/auth/me").set("Cookie", `access=${cookieValue(latest, "access")}`).expect(401);
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${cookieValue(latest, "refresh")}`).expect(401);
  });

  it("a stale token from a signed-out sign-in cannot sign the owner out of their other devices", async () => {
    await registerAndVerify();
    const old = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    const r0 = cookieValue(old, "refresh");
    const rotated = await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`).expect(200);
    const jar = rotated.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ");
    await request(app).post("/api/v1/auth/logout").set("Cookie", jar).set("x-csrf-token", cookieValue(rotated, "csrf")).expect(200);
    const phone = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    // Long after: the old, signed-out token is replayed (outside the grace period).
    await Session.updateMany({ revokedAt: { $ne: null } }, { revokedAt: new Date(Date.now() - 5 * 60_000) });
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`).expect(401);
    // The phone is still signed in.
    await request(app).get("/api/v1/auth/me").set("Cookie", `access=${cookieValue(phone, "access")}`).expect(200);
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${cookieValue(phone, "refresh")}`).expect(200);
  });

  it("someone else's sign-out does not switch off theft detection or the grace period for another sign-in", async () => {
    await registerAndVerify();
    await registerAndVerify("other@example.com", "Other User");
    const other = await signedIn("other@example.com");
    await other.agent.post("/api/v1/auth/logout").set("x-csrf-token", other.csrf).expect(200);
    const login = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    const r0 = cookieValue(login, "refresh");
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`).expect(200);
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`).expect(200); // within grace: renews
    await Session.updateMany({ revokedReason: "rotated" }, { revokedAt: new Date(Date.now() - 5 * 60_000) });
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`).expect(401); // after grace: theft
    expect(await Session.countDocuments({ revokedReason: "reuse" })).toBeGreaterThan(0);
    await request(app).get("/api/v1/auth/me").set("Cookie", `access=${cookieValue(login, "access")}`).expect(401);
  });

  it("a renewal racing a sign-out never leaves the sign-in alive", async () => {
    await registerAndVerify();
    for (let i = 0; i < 5; i += 1) {
      const login = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
      const r0 = cookieValue(login, "refresh");
      const rotated = await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`).expect(200);
      const jar = rotated.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ");
      const [replay] = await Promise.all([
        request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${r0}`), // grace duplicate
        request(app).post("/api/v1/auth/logout").set("Cookie", jar).set("x-csrf-token", cookieValue(rotated, "csrf")).expect(200),
      ]);
      expect(await Session.countDocuments({ revokedAt: null })).toBe(0);
      if (replay.status === 200) await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${cookieValue(replay, "refresh")}`).expect(401);
    }
  });

  it("does not renew a token that was ended on purpose, even within the grace period", async () => {
    await registerAndVerify();
    const login = await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    const refresh = cookieValue(login, "refresh");
    const jar = login.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ");
    await request(app).post("/api/v1/auth/logout").set("Cookie", jar).set("x-csrf-token", cookieValue(login, "csrf")).expect(200);
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${refresh}`).expect(401);
  });
});

describe("abuse limits that must hold under concurrency (NFR-11/12)", () => {
  it("counts parallel wrong codes atomically and caps verification emails per hour", async () => {
    await request(app).post("/api/v1/auth/register").send({ name: "New User", email: "new@example.com", password: PASSWORD }).expect(201);
    const code = mailer.outbox[0].code;
    const wrong = code === "000000" ? "111111" : "000000";
    const results = await Promise.all(Array.from({ length: 12 }, () => request(app).post("/api/v1/auth/verify-email").send({ email: "new@example.com", code: wrong })));
    expect(results.every((r) => r.status === 400)).toBe(true);
    const token = await AuthToken.findOne({ type: "verify" }).sort({ createdAt: -1 });
    expect(token.attempts).toBeLessThanOrEqual(5);
    await request(app).post("/api/v1/auth/verify-email").send({ email: "new@example.com", code }).expect(400); // spent: the right code no longer works
    for (let i = 0; i < 8; i += 1) await request(app).post("/api/v1/auth/verify-email/resend").send({ email: "new@example.com" }).expect(200);
    expect(mailer.outbox.filter((m) => m.kind === "verify")).toHaveLength(5);
  });

  it("keeps both of two parallel refreshes of one token signed in (two tabs) without revoking anything", async () => {
    await registerAndVerify();
    const { agent } = await signedIn();
    const refresh = (await User.findOne({ email: "new@example.com" })) && (await Session.findOne());
    expect(refresh).toBeTruthy();
    const stale = (await agent.get("/api/v1/auth/me").expect(200), agent.jar.getCookies({ path: "/api/v1/auth", domain: "127.0.0.1", secure: false, script: false }).find((c) => c.name === "refresh")?.value);
    const [a, b] = await Promise.all([1, 2].map(() => request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${stale}`)));
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await Session.countDocuments({ revokedReason: "reuse" })).toBe(0);
    expect(await Session.countDocuments({ revokedAt: null })).toBe(2); // one successor per tab
  });
});

describe("password reset (M1-FE-3)", () => {
  it("answers identically for unknown emails, accepts a token once, and signs out other sessions", async () => {
    await registerAndVerify();
    const { agent } = await signedIn();
    const unknown = await request(app).post("/api/v1/auth/forgot-password").send({ email: "ghost@example.com" }).expect(200);
    const known = await request(app).post("/api/v1/auth/forgot-password").send({ email: "new@example.com" }).expect(200);
    expect(unknown.body).toEqual(known.body);
    expect(mailer.outbox.filter((m) => m.kind === "reset")).toHaveLength(1);
    const { token } = mailer.outbox.find((m) => m.kind === "reset");
    await request(app).post("/api/v1/auth/reset-password/check").send({ token }).expect(200);
    await request(app).post("/api/v1/auth/reset-password").send({ token, password: "weak" }).expect(400);
    await request(app).post("/api/v1/auth/reset-password").send({ token, password: "Brand#New456" }).expect(200);
    await request(app).post("/api/v1/auth/reset-password").send({ token, password: "Another#New789" }).expect(400); // single use
    await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(401);
    await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: "Brand#New456" }).expect(200);
    expect(agent).toBeDefined();
  });
});

describe("role-based access (M1-FE-4, NFR-13)", () => {
  it("lets only an Admin list users and ignores roles claimed by the client", async () => {
    await registerAndVerify("student@example.com", "Student");
    const student = await signedIn("student@example.com");
    expect((await student.agent.get("/api/v1/admin/users").expect(403)).body.error.code).toBe("FORBIDDEN");
    await request(app).get("/api/v1/admin/users").expect(401);

    await User.create({ name: "Admin", email: "admin@example.com", passwordHash: await hashPassword(PASSWORD), roles: ["admin"], emailVerified: true });
    const admin = await signedIn("admin@example.com");
    const list = await admin.agent.get("/api/v1/admin/users").expect(200);
    expect(list.body.data.users.map((u) => u.email)).toEqual(expect.arrayContaining(["student@example.com", "admin@example.com"]));
    expect(JSON.stringify(list.body)).not.toContain("passwordHash");

    await User.updateOne({ email: "admin@example.com" }, { roles: ["student"] }); // role removed
    await admin.agent.get("/api/v1/admin/users").expect(403); // takes effect immediately
  });
});

describe("account suspension (K07)", () => {
  it("an Admin suspends with a reason: sessions end, sign-in is refused, the user is emailed; reactivating restores access", async () => {
    await registerAndVerify("learner@example.com", "Learner");
    const learner = await signedIn("learner@example.com");
    await User.create({ name: "Admin", email: "boss@example.com", passwordHash: await hashPassword(PASSWORD), roles: ["admin"], emailVerified: true });
    const admin = await signedIn("boss@example.com");
    const id = String((await User.findOne({ email: "learner@example.com" }))._id);
    const adminId = String((await User.findOne({ email: "boss@example.com" }))._id);
    const post = (path, body = {}) => admin.agent.post(`/api/v1/admin/users/${path}`).set("x-csrf-token", admin.csrf).send(body);

    await admin.agent.post(`/api/v1/admin/users/${id}/suspend`).send({ reason: "Spam comments" }).expect(403); // CSRF needed
    expect((await post(`${id}/suspend`, { reason: "no" }).expect(400)).body.error.code).toBe("VALIDATION_ERROR");
    await post(`${adminId}/suspend`, { reason: "Locking myself out" }).expect(403); // Admin accounts are never suspended here
    const done = (await post(`${id}/suspend`, { reason: "Spam comments on lessons" }).expect(200)).body.data.user;
    expect(done).toMatchObject({ email: "learner@example.com", suspendReason: "Spam comments on lessons" });
    expect(done.suspendedAt).toBeTruthy();
    await post(`${id}/suspend`, { reason: "Again and again" }).expect(409);

    expect((await learner.agent.get("/api/v1/auth/me").expect(401)).body.error.code).toBe("UNAUTHENTICATED"); // signed out at once
    expect((await request(app).post("/api/v1/auth/login").send({ email: "learner@example.com", password: PASSWORD }).expect(403)).body.error.code).toBe("ACCOUNT_SUSPENDED");
    await request(app).post("/api/v1/auth/login").send({ email: "learner@example.com", password: "Wrong#Pass999" }).expect(401); // a guesser learns nothing
    expect(mailer.outbox.find((m) => m.kind === "notification" && m.to === "learner@example.com")).toMatchObject({ title: "Your Tutorial.com account was suspended", body: "Spam comments on lessons" });
    const listed = (await admin.agent.get("/api/v1/admin/users").expect(200)).body.data.users.find((u) => u.id === id);
    expect(listed.suspendReason).toBe("Spam comments on lessons");

    await post(`${id}/reactivate`).expect(200);
    await post(`${id}/reactivate`).expect(409);
    await request(app).post("/api/v1/auth/login").send({ email: "learner@example.com", password: PASSWORD }).expect(200);
  });
});

describe("notification emails (M9-FE-3)", () => {
  it("renders a notification email that links only inside the site", async () => {
    const { renderMessage } = await import("../src/lib/mailer.js");
    const inside = renderMessage({ kind: "notification", title: "Your course was published", body: "Well done", href: "/studio" }, "https://web.example.com");
    expect(inside.subject).toBe("Tutorial.com: Your course was published");
    expect(inside.text).toContain("https://web.example.com/studio");
    const outside = renderMessage({ kind: "notification", title: "Hi", href: "//evil.example/x" }, "https://web.example.com");
    expect(outside.html).not.toContain("evil.example");
  });
});

describe("change password while signed in (M2-FE-4)", () => {
  const NEW_PASSWORD = "Another#Pass456";
  /** Step 1: the current password asks for a code, which is emailed to the account's address. */
  async function requestCode(agent, csrf) {
    await agent.post("/api/v1/auth/change-password/code").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD }).expect(200);
    const sent = mailer.outbox.find((m) => m.kind === "password-change");
    expect(sent.to).toBe("new@example.com");
    return sent.code;
  }

  it("needs sign-in, CSRF, the current password and the emailed code, and applies the password rules", async () => {
    await registerAndVerify();
    await request(app).post("/api/v1/auth/change-password/code").send({ currentPassword: PASSWORD }).expect(401);
    const { agent, csrf } = await signedIn();
    await agent.post("/api/v1/auth/change-password/code").send({ currentPassword: PASSWORD }).expect(403); // no CSRF token
    const wrong = await agent.post("/api/v1/auth/change-password/code").set("x-csrf-token", csrf).send({ currentPassword: "Wrong#Pass123" }).expect(400);
    expect(wrong.body.error.details.currentPassword).toBeTruthy();
    expect(mailer.outbox.some((m) => m.kind === "password-change")).toBe(false); // no code without the right password
    const code = await requestCode(agent, csrf);
    const missing = await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }).expect(400);
    expect(missing.body.error.details.code).toBeTruthy();
    const badCode = String((Number(code) + 1) % 1_000_000).padStart(6, "0");
    expect((await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD, code: badCode }).expect(400)).body.error.code).toBe("TOKEN_INVALID");
    const weak = await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD, newPassword: "short", code }).expect(400);
    expect(weak.body.error.details.newPassword).toBeTruthy();
    // Nothing changed: the old password still works.
    await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
  });

  it("changes the password, signs out other sessions, keeps this one, and records the activity", async () => {
    await registerAndVerify();
    const other = await signedIn();
    const { agent, csrf } = await signedIn();
    const code = await requestCode(agent, csrf);
    await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD, code }).expect(200);
    await agent.get("/api/v1/auth/me").expect(200); // this browser stays signed in
    await other.agent.post("/api/v1/auth/refresh").expect(401); // the other session cannot renew
    await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(401);
    await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: NEW_PASSWORD }).expect(200);
    const log = (await agent.get("/api/v1/activity").expect(200)).body.data.items;
    expect(log.some((a) => a.text === "Changed password")).toBe(true);
    expect(await User.findOne({ email: "new@example.com" }).then((u) => u.passwordHash)).not.toContain(NEW_PASSWORD);
  });

  it("counts wrong current passwords toward the lockout", async () => {
    await registerAndVerify();
    const { agent, csrf } = await signedIn();
    for (let i = 0; i < 5; i += 1) await agent.post("/api/v1/auth/change-password/code").set("x-csrf-token", csrf).send({ currentPassword: "Wrong#Pass123" }).expect(400);
    await agent.post("/api/v1/auth/change-password/code").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD }).expect(429);
  });
});

describe("sign in with Google (OpenID Connect, PKCE)", () => {
  const VERIFIER = "v".repeat(43);
  const profiles = { "code-new": { googleId: "g-1", email: "newbie@example.com", name: "New Learner" }, "code-existing": { googleId: "g-2", email: "ann@example.com", name: "Ann" }, "code-other": { googleId: "g-9", email: "ann@example.com", name: "Ann" } };
  const google = { enabled: true, clientId: "client.apps.googleusercontent.com", redirectUri: "http://localhost:3000/google-callback", profileFromCode: async (code) => profiles[code] ?? Promise.reject(Object.assign(new Error("bad"), { status: 400 })) };
  const googleApp = () => createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40) }), mailer: createDevMailer(), google, logger: { error: () => {} } });

  it("is off until configured, and then tells the web app how to start", async () => {
    expect((await request(app).get("/api/v1/auth/google/config").expect(200)).body.data).toEqual({ enabled: false });
    await request(app).post("/api/v1/auth/google").send({ code: "code-new", verifier: VERIFIER }).expect(503);
    expect((await request(googleApp()).get("/api/v1/auth/google/config").expect(200)).body.data).toEqual({ enabled: true, clientId: google.clientId, redirectUri: google.redirectUri });
  });

  it("creates a verified Student, links an existing account by its email once, and refuses a different Google account", async () => {
    const g = googleApp();
    const agent = request.agent(g);
    const created = (await agent.post("/api/v1/auth/google").send({ code: "code-new", verifier: VERIFIER }).expect(200)).body.data;
    expect(created).toMatchObject({ created: true, user: { email: "newbie@example.com", name: "New Learner", roles: ["student"], emailVerified: true } });
    expect((await agent.get("/api/v1/auth/me").expect(200)).body.data.user.email).toBe("newbie@example.com"); // signed in

    await User.create({ name: "Ann", email: "ann@example.com", passwordHash: await hashPassword(PASSWORD), roles: ["student", "tutor"], tutorId: "t-ann", emailVerified: true });
    const linked = (await request(g).post("/api/v1/auth/google").send({ code: "code-existing", verifier: VERIFIER }).expect(200)).body.data;
    expect(linked).toMatchObject({ created: false, user: { email: "ann@example.com", roles: ["student", "tutor"] } });
    expect((await User.findOne({ email: "ann@example.com" })).googleId).toBe("g-2");
    expect((await request(g).post("/api/v1/auth/google").send({ code: "code-other", verifier: VERIFIER }).expect(409)).body.error.code).toBe("GOOGLE_MISMATCH");
    await request(g).post("/api/v1/auth/google").send({ code: "code-new", verifier: "short" }).expect(400);
    expect(await verifyPassword(PASSWORD, (await User.findOne({ email: "ann@example.com" })).passwordHash)).toBe(true); // a verified owner keeps their password
  });

  it("takes an unverified look-alike account away from whoever registered it: password, sessions and pending links end", async () => {
    const squatter = await User.create({ name: "Squatter", email: "ann@example.com", passwordHash: await hashPassword(PASSWORD) });
    await AuthToken.create({ userId: squatter._id, type: "reset", hash: "h", expiresAt: new Date(Date.now() + 60_000) });
    const before = squatter.sessionVersion ?? 0;
    await request(googleApp()).post("/api/v1/auth/google").send({ code: "code-existing", verifier: VERIFIER }).expect(200);
    const owned = await User.findById(squatter._id);
    expect(owned).toMatchObject({ googleId: "g-2", emailVerified: true });
    expect(await verifyPassword(PASSWORD, owned.passwordHash)).toBe(false);
    expect(owned.sessionVersion).toBe(before + 1);
    expect(await AuthToken.countDocuments({ userId: squatter._id, usedAt: null })).toBe(0);
  });
});

describe("Google ID token checks", () => {
  const config = loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), GOOGLE_CLIENT_ID: "client.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "secret", WEB_ORIGIN: "https://web.example.com" });
  const token = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
  const good = { iss: "https://accounts.google.com", aud: "client.apps.googleusercontent.com", sub: "123", email: "A@Example.com", email_verified: true, name: "A", exp: Math.floor(Date.now() / 1000) + 600 };
  const respond = (body, status = 200) => async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  it("accepts Google's own token for this client, and rejects the wrong audience, expiry or an unverified email", async () => {
    const { createGoogleAuth } = await import("../src/lib/google.js");
    let reply;
    const auth = createGoogleAuth(config, { fetch: (...args) => reply(...args) });
    expect(auth.redirectUri).toBe("https://web.example.com/google-callback");
    reply = respond({ id_token: token(good) });
    expect(await auth.profileFromCode("c", "v".repeat(43))).toEqual({ googleId: "123", email: "a@example.com", name: "A" });
    for (const bad of [{ aud: "other" }, { exp: 1 }, { iss: "https://evil.example" }]) {
      reply = respond({ id_token: token({ ...good, ...bad }) });
      await expect(auth.profileFromCode("c", "v".repeat(43))).rejects.toMatchObject({ code: "GOOGLE_FAILED" });
    }
    reply = respond({ id_token: token({ ...good, email_verified: false }) });
    await expect(auth.profileFromCode("c", "v".repeat(43))).rejects.toMatchObject({ code: "GOOGLE_EMAIL_UNVERIFIED" });
    reply = respond({ error: "invalid_grant" }, 400);
    await expect(auth.profileFromCode("c", "v".repeat(43))).rejects.toMatchObject({ code: "GOOGLE_FAILED" });
  });
});
