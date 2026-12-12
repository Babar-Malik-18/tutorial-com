import mongoose from "mongoose";
import nodemailer from "nodemailer";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createStaffAccount } from "../src/bootstrap.js";
import { loadConfig } from "../src/config.js";
import { createDevMailer, createMailer, createRelayMailer, createSmtpMailer, renderMessage } from "../src/lib/mailer.js";
import { User } from "../src/models/index.js";

const env = { NODE_ENV: "test", JWT_SECRET: "x".repeat(40) };
const PASSWORD = "Strong#Pass123";
let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();
});

describe("email delivery (M1-FE-3, M1-FE-6, D12)", () => {
  it("uses the in-memory mailer unless SMTP is configured, and validates the SMTP settings", () => {
    expect(createMailer(loadConfig(env)).delivers).toBe(false);
    const smtp = { ...env, SMTP_HOST: "localhost", MAIL_FROM: "Tutorial.com <no-reply@example.com>" };
    expect(createMailer(loadConfig(smtp)).delivers).toBe(true);
    expect(() => loadConfig({ ...env, SMTP_HOST: "localhost" })).toThrow(/MAIL_FROM/);
    expect(() => loadConfig({ ...smtp, SMTP_USER: "u" })).toThrow(/SMTP_USER/);
    // Blank lines copied from .env.example count as unset.
    expect(createMailer(loadConfig({ ...env, SMTP_HOST: "", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", LANGUAGE_SERVICE_URL: "" })).delivers).toBe(false);
  });

  it("renders the verification code and a single-use reset link, and hands them to the SMTP transport", async () => {
    const config = loadConfig({ ...env, SMTP_HOST: "localhost", MAIL_FROM: "no-reply@example.com" });
    const transport = nodemailer.createTransport({ jsonTransport: true });
    const sent = [];
    const mailer = createSmtpMailer(config, { sendMail: async (m) => sent.push(JSON.parse((await transport.sendMail(m)).message)) });
    await mailer.send({ to: "a@example.com", kind: "verify", code: "123456" });
    await mailer.send({ to: "a@example.com", kind: "reset", token: "tok-abc" });
    expect(sent[0]).toMatchObject({ subject: "Your Tutorial.com verification code" });
    expect(sent[0].text).toContain("123456");
    expect(sent[1].text).toContain("http://localhost:3000/reset-password?token=tok-abc");
    expect(sent[1].from.address).toBe("no-reply@example.com");
    expect(() => renderMessage({ kind: "other" }, "x")).toThrow();
  });

  it("answers identically when the mail service fails, so it cannot reveal which emails exist", async () => {
    const failing = { delivers: true, send: async () => { throw new Error("smtp down"); } };
    const app = createApp({ config: loadConfig(env), mailer: failing, logger: { error: () => {} } });
    await request(app).post("/api/v1/auth/register").send({ name: "Real User", email: "real@example.com", password: PASSWORD }).expect(201);
    const known = await request(app).post("/api/v1/auth/forgot-password").send({ email: "real@example.com" });
    const unknown = await request(app).post("/api/v1/auth/forgot-password").send({ email: "nobody@example.com" });
    expect(known.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
  });

  it("exposes the development mailbox only without SMTP and outside production", async () => {
    const dev = createDevMailer();
    const app = createApp({ config: loadConfig({ ...env, DEV_MAILBOX: "true" }), mailer: dev, logger: { error: () => {} } });
    await request(app).post("/api/v1/auth/register").send({ name: "Real User", email: "real@example.com", password: PASSWORD }).expect(201);
    const res = await request(app).get("/api/v1/dev/mailbox").query({ email: "Real@Example.com" }).expect(200);
    expect(res.body.data.messages[0]).toMatchObject({ kind: "verify", to: "real@example.com" });
    expect((await request(app).get("/api/v1/dev/mailbox").query({ email: "other@example.com" })).body.data.messages).toEqual([]);

    // Opt-in: without DEV_MAILBOX the endpoint does not exist, and it never exists in production or beside SMTP.
    const optedOut = createApp({ config: loadConfig(env), mailer: createDevMailer(), logger: { error: () => {} } });
    expect((await request(optedOut).get("/api/v1/dev/mailbox").query({ email: "real@example.com" })).status).toBe(404);
    expect(() => loadConfig({ ...env, NODE_ENV: "production", DEV_MAILBOX: "true" })).toThrow(/DEV_MAILBOX/);
    const prod = createApp({ config: loadConfig({ ...env, NODE_ENV: "production" }), mailer: createDevMailer(), logger: { error: () => {} } });
    expect((await request(prod).get("/api/v1/dev/mailbox").query({ email: "real@example.com" })).status).toBe(404);
    const smtp = createApp({ config: loadConfig({ ...env, DEV_MAILBOX: "true", SMTP_HOST: "h", MAIL_FROM: "a@b.co" }), mailer: { delivers: true, send: async () => {} }, logger: { error: () => {} } });
    expect((await request(smtp).get("/api/v1/dev/mailbox").query({ email: "real@example.com" })).status).toBe(404);
  });
});

describe("staff account bootstrap (DOC-23a)", () => {
  it("creates a verified Admin who can sign in, and refuses duplicates and weak passwords", async () => {
    const made = await createStaffAccount({ name: "First Admin", email: "Boss@Example.com", role: "admin", password: PASSWORD });
    expect(made).toMatchObject({ email: "boss@example.com", role: "admin" });
    const user = await User.findOne({ email: "boss@example.com" });
    expect(user.roles).toEqual(["admin"]);
    expect(user.emailVerified).toBe(true);
    expect(user.passwordHash).not.toContain(PASSWORD);

    const app = createApp({ config: loadConfig(env), logger: { error: () => {} } });
    await request(app).post("/api/v1/auth/login").send({ email: "boss@example.com", password: PASSWORD }).expect(200);

    await expect(createStaffAccount({ name: "Again", email: "boss@example.com", role: "admin", password: PASSWORD })).rejects.toThrow(/already exists/);
    await expect(createStaffAccount({ name: "Weak", email: "w@example.com", role: "checker", password: "short" })).rejects.toThrow(/too weak/);
    await expect(createStaffAccount({ name: "Tutor", email: "t@example.com", role: "tutor", password: PASSWORD })).rejects.toThrow(/Invalid input/);
  });
});

describe("pagination (API convention)", () => {
  it("pages lists with ?page and ?limit, reports totals in meta, and ignores bad values", async () => {
    await createStaffAccount({ name: "First Admin", email: "boss@example.com", role: "admin", password: PASSWORD });
    for (let i = 0; i < 4; i++) await User.create({ name: `Student ${i}`, email: `s${i}@example.com`, passwordHash: "x", emailVerified: true });
    const app = createApp({ config: loadConfig(env), logger: { error: () => {} } });
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({ email: "boss@example.com", password: PASSWORD }).expect(200);

    const first = await agent.get("/api/v1/admin/users?limit=2&page=1").expect(200);
    const second = await agent.get("/api/v1/admin/users?limit=2&page=2").expect(200);
    expect(first.body.data.users).toHaveLength(2);
    expect(first.body.meta).toEqual({ page: 1, limit: 2, total: 5, pages: 3 });
    expect(second.body.data.users.map((u) => u.email)).not.toEqual(first.body.data.users.map((u) => u.email));

    const defaults = await agent.get("/api/v1/admin/users?limit=abc&page=-3").expect(200);
    expect(defaults.body.meta).toMatchObject({ page: 1, limit: 500, total: 5 });
    expect((await agent.get("/api/v1/admin/users?limit=999999")).body.meta.limit).toBe(500);
  });
});

describe("OpenAPI document (docs/api/openapi.yaml)", () => {
  it("is valid YAML and every documented path and method is a real route", async () => {
    const { parse } = await import("yaml");
    const { readFileSync } = await import("node:fs");
    const spec = parse(readFileSync(new URL("../../../docs/api/openapi.yaml", import.meta.url), "utf8"));
    expect(spec.openapi).toBe("3.1.0");
    const app = createApp({ config: loadConfig({ ...env, DEV_MAILBOX: "true" }), logger: { error: () => {} } });
    const missing = [];
    for (const [path, ops] of Object.entries(spec.paths)) {
      for (const method of Object.keys(ops)) {
        const url = `/api/v1${path.replace("{id}", "000000000000000000000000").replace("{section}", "privacy")}${path === "/dev/mailbox" ? "?email=a@b.co" : ""}`;
        const res = await request(app)[method](url).send({});
        if (res.body?.error?.message === "That endpoint does not exist.") missing.push(`${method.toUpperCase()} ${path}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("email over the HTTPS relay (D12; free hosting blocks SMTP)", () => {
  const relay = { ...env, MAIL_RELAY_URL: "https://script.google.com/macros/s/abc/exec", MAIL_RELAY_SECRET: "s".repeat(32) };

  it("is preferred over SMTP when set, and its settings are validated", () => {
    const mailer = createMailer(loadConfig({ ...relay, SMTP_HOST: "localhost", MAIL_FROM: "a@b.co" }));
    expect(mailer.delivers).toBe(true);
    expect(() => loadConfig({ ...env, MAIL_RELAY_URL: relay.MAIL_RELAY_URL })).toThrow(/together/);
    expect(() => loadConfig({ ...relay, MAIL_RELAY_URL: "http://example.com/exec" })).toThrow(/https/);
    expect(() => loadConfig({ ...relay, MAIL_RELAY_SECRET: "short" })).toThrow(/24 characters/);
  });

  it("posts the rendered message with the secret, and a refusal fails without revealing the request", async () => {
    const calls = [];
    const answer = { status: 200, body: { ok: true } };
    const fakeFetch = async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(answer.body), { status: answer.status });
    };
    const mailer = createRelayMailer(loadConfig(relay), fakeFetch);
    await mailer.send({ to: "learner@example.com", kind: "verify", code: "123456" });
    expect(calls[0].url).toBe(relay.MAIL_RELAY_URL);
    expect(calls[0].init.method).toBe("POST");
    const body = JSON.parse(calls[0].init.body);
    expect(body).toMatchObject({ secret: relay.MAIL_RELAY_SECRET, to: "learner@example.com", subject: "Your Tutorial.com verification code" });
    expect(body.text).toContain("123456");
    expect(body.html).toContain("123456");

    answer.body = { ok: false, error: "forbidden" };
    const error = await mailer.send({ to: "learner@example.com", kind: "verify", code: "654321" }).catch((e) => e);
    expect(error.message).toMatch(/refused.*forbidden/);
    expect(error.message).not.toContain(relay.MAIL_RELAY_SECRET);
    expect(error.message).not.toContain("654321");
  });
});
