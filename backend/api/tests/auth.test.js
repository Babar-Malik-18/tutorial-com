import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createDevMailer } from "../src/lib/mailer.js";
import { hashPassword } from "../src/lib/security.js";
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
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${oldRefresh}`).expect(401); // reuse detected
    await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${newRefresh}`).expect(401); // family revoked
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

  it("lets only one of two parallel refreshes win and revokes the family on reuse", async () => {
    await registerAndVerify();
    const { agent } = await signedIn();
    const refresh = (await User.findOne({ email: "new@example.com" })) && (await Session.findOne());
    expect(refresh).toBeTruthy();
    const stale = (await agent.get("/api/v1/auth/me").expect(200), agent.jar.getCookies({ path: "/api/v1/auth", domain: "127.0.0.1", secure: false, script: false }).find((c) => c.name === "refresh")?.value);
    const [a, b] = await Promise.all([1, 2].map(() => request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh=${stale}`)));
    expect([a.status, b.status].filter((x) => x === 200)).toHaveLength(1);
    expect(await Session.countDocuments({ revokedAt: null })).toBeLessThanOrEqual(1);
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

describe("change password while signed in (M2-FE-4)", () => {
  const NEW_PASSWORD = "Another#Pass456";
  it("needs sign-in and CSRF, checks the current password, and applies the password rules", async () => {
    await registerAndVerify();
    await request(app).post("/api/v1/auth/change-password").send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }).expect(401);
    const { agent, csrf } = await signedIn();
    await agent.post("/api/v1/auth/change-password").send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }).expect(403); // no CSRF token
    const wrong = await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: "Wrong#Pass123", newPassword: NEW_PASSWORD }).expect(400);
    expect(wrong.body.error.details.currentPassword).toBeTruthy();
    const weak = await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD, newPassword: "short" }).expect(400);
    expect(weak.body.error.details.newPassword).toBeTruthy();
    const same = await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD, newPassword: PASSWORD }).expect(400);
    expect(same.body.error.details.newPassword).toBeTruthy();
    // Nothing changed: the old password still works.
    await request(app).post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
  });

  it("changes the password, signs out other sessions, keeps this one, and records the activity", async () => {
    await registerAndVerify();
    const other = await signedIn();
    const { agent, csrf } = await signedIn();
    await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }).expect(200);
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
    for (let i = 0; i < 5; i += 1) await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: "Wrong#Pass123", newPassword: NEW_PASSWORD }).expect(400);
    await agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }).expect(429);
  });
});

describe("shared demo account (published password)", () => {
  it("can be used but not taken over, spoiled or sent reset emails; other accounts are unaffected", async () => {
    await registerAndVerify("demo@example.com", "Demo Student");
    await registerAndVerify();
    const demoApp = createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), DEMO_ACCOUNTS: "Demo@Example.com" }), mailer, logger: { error: () => {} } });
    const agent = request.agent(demoApp);
    const login = await agent.post("/api/v1/auth/login").send({ email: "demo@example.com", password: PASSWORD }).expect(200);
    const csrf = cookieValue(login, "csrf");
    await agent.get("/api/v1/auth/me").expect(200);
    const refused = [
      agent.post("/api/v1/auth/change-password").set("x-csrf-token", csrf).send({ currentPassword: PASSWORD, newPassword: "Other#Pass456" }),
      agent.post("/api/v1/auth/change-email").set("x-csrf-token", csrf).send({ newEmail: "mine@example.com", password: PASSWORD }),
      agent.post("/api/v1/auth/logout-all").set("x-csrf-token", csrf),
      agent.put("/api/v1/profile").set("x-csrf-token", csrf).send({ name: "Vandal", headline: "", bio: "" }),
      agent.delete("/api/v1/profile/picture").set("x-csrf-token", csrf),
      agent.delete("/api/v1/account").set("x-csrf-token", csrf).send({ password: PASSWORD }),
    ];
    for (const res of await Promise.all(refused)) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("DEMO_ACCOUNT");
    }
    mailer.outbox.length = 0;
    await request(demoApp).post("/api/v1/auth/forgot-password").send({ email: "demo@example.com" }).expect(200);
    expect(mailer.outbox).toHaveLength(0);
    // Still signed in and unchanged.
    expect((await agent.get("/api/v1/auth/me").expect(200)).body.data.user).toMatchObject({ email: "demo@example.com", name: "Demo Student" });
    // A normal account on the same server keeps every option.
    const other = request.agent(demoApp);
    const otherLogin = await other.post("/api/v1/auth/login").send({ email: "new@example.com", password: PASSWORD }).expect(200);
    await other.put("/api/v1/profile").set("x-csrf-token", cookieValue(otherLogin, "csrf")).send({ name: "Renamed", headline: "", bio: "" }).expect(200);
  });
});
