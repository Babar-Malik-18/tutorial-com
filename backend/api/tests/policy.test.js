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
async function signIn(email, roles) {
  await User.create({ name: email.split("@")[0], email, passwordHash: await hashPassword(PASSWORD), emailVerified: true, roles });
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);
  const csrf = cookieValue(res, "csrf");
  return { get: (p) => agent.get(`/api/v1${p}`), put: (p, b) => agent.put(`/api/v1${p}`).set("x-csrf-token", csrf).send(b), del: (p) => agent.delete(`/api/v1${p}`).set("x-csrf-token", csrf).send({}), raw: agent };
}

describe("monetization policy (K12, provisional)", () => {
  it("is readable by any signed-in user, starts at the provisional values, and needs sign-in", async () => {
    await request(app).get("/api/v1/policy/monetization").expect(401);
    const student = await signIn("s@example.com", ["student"]);
    expect((await student.get("/policy/monetization").expect(200)).body.data).toEqual({ thresholdViews: 5000, tutorShareBp: 7000, minWithdrawalMinor: 5000 });
  });

  it("only an Admin changes it; invalid values are rejected and leave the policy unchanged; it can be restored", async () => {
    const student = await signIn("s@example.com", ["student"]);
    const admin = await signIn("a@example.com", ["student", "admin"]);
    const next = { thresholdViews: 1000, tutorShareBp: 6000, minWithdrawalMinor: 2500 };
    await student.put("/policy/monetization", next).expect(403);
    await student.del("/policy/monetization").expect(403);
    for (const bad of [{ ...next, thresholdViews: 0 }, { ...next, tutorShareBp: 6050 }, { ...next, tutorShareBp: 10100 }, { ...next, minWithdrawalMinor: -1 }, { ...next, thresholdViews: 1.5 }, { thresholdViews: 1000 }]) {
      await admin.put("/policy/monetization", bad).expect(400);
    }
    expect((await student.get("/policy/monetization")).body.data.thresholdViews).toBe(5000);
    expect((await admin.put("/policy/monetization", next).expect(200)).body.data).toEqual(next);
    expect((await student.get("/policy/monetization")).body.data).toEqual(next); // everyone sees the Admin's values
    expect((await admin.get("/activity")).body.data.items.some((a) => a.text === "Updated the monetization policy")).toBe(true);
    expect((await admin.del("/policy/monetization").expect(200)).body.data).toEqual({ thresholdViews: 5000, tutorShareBp: 7000, minWithdrawalMinor: 5000 });
  });
});
