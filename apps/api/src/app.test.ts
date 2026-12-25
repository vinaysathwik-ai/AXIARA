import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();
const runId = Date.now();
const userA = {
  name: "Alice Learner",
  email: `alice.${runId}@recallx.test`,
  password: "StrongPassword123",
};
const userB = {
  name: "Bob Learner",
  email: `bob.${runId}@recallx.test`,
  password: "StrongPassword456",
};

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.user.deleteMany({
    where: { email: { in: [userA.email, userB.email] } },
  });
  await prisma.$disconnect();
});

describe("Phase 1 API: Health, Auth, Profile & Dashboard", () => {
  it("returns healthy status from GET /api/health", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe("ok");
  });

  it("rejects unauthenticated access to protected routes", async () => {
    const meRes = await request(app).get("/api/auth/me");
    expect(meRes.status).toBe(401);
    const dashRes = await request(app).get("/api/dashboard/summary");
    expect(dashRes.status).toBe(401);
    const calRes = await request(app).get("/api/calendar");
    expect(calRes.status).toBe(401);
  });

  it("registers, persists session cookie, reads profile, updates theme, and logs out", async () => {
    const agent = request.agent(app);

    const reg = await agent.post("/api/auth/register").send(userA);
    expect(reg.status).toBe(201);
    expect(reg.body.success).toBe(true);
    expect(reg.body.data.user.email).toBe(userA.email);
    expect(reg.body.data.user).not.toHaveProperty("passwordHash");
    expect(reg.headers["set-cookie"]?.[0]).toContain("HttpOnly");

    // Duplicate registration rejected
    const dup = await request(app).post("/api/auth/register").send(userA);
    expect(dup.status).toBe(409);

    // Me endpoint works with session cookie
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.data.user.name).toBe(userA.name);

    // Update profile & theme preference
    const patch = await agent
      .patch("/api/users/me")
      .send({ name: "Alice Updated", themePreference: "DARK" });
    expect(patch.status).toBe(200);
    expect(patch.body.data.user.name).toBe("Alice Updated");
    expect(patch.body.data.user.themePreference).toBe("DARK");

    // Dashboard summary returns greeting, quote, and zeroed real DB stats
    const dash = await agent.get("/api/dashboard/summary");
    expect(dash.status).toBe(200);
    expect(dash.body.data.greeting).toContain("Alice");
    expect(dash.body.data.quote.text.length).toBeGreaterThan(5);
    expect(dash.body.data.stats.documentsCount).toBe(0);
    expect(dash.body.data.pendingTopics).toEqual([]);

    // Calendar returns real empty array for new user
    const cal = await agent.get("/api/calendar?month=2026-12");
    expect(cal.status).toBe(200);
    expect(cal.body.data.month).toBe("2026-12");
    expect(cal.body.data.days).toEqual([]);

    // Reject invalid calendar month format
    const badCal = await agent.get("/api/calendar?month=2026-13");
    expect(badCal.status).toBe(422);

    // Logout revokes session in PostgreSQL
    const logout = await agent.post("/api/auth/logout");
    expect(logout.status).toBe(200);

    const meAfterLogout = await agent.get("/api/auth/me");
    expect(meAfterLogout.status).toBe(401);

    // Login fails with wrong password, succeeds with right password
    const badLogin = await agent
      .post("/api/auth/login")
      .send({ email: userA.email, password: "wrong" });
    expect(badLogin.status).toBe(401);

    const goodLogin = await agent
      .post("/api/auth/login")
      .send({ email: userA.email, password: userA.password });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.data.user.themePreference).toBe("DARK");
  });

  it("isolates users' dashboard stats and calendar data", async () => {
    const agentA = request.agent(app);
    const agentB = request.agent(app);

    await agentA.post("/api/auth/login").send({
      email: userA.email,
      password: userA.password,
    });
    const regB = await agentB.post("/api/auth/register").send(userB);
    expect(regB.status).toBe(201);

    const meA = await agentA.get("/api/auth/me");
    const meB = await agentB.get("/api/auth/me");
    expect(meA.body.data.user.id).not.toBe(meB.body.data.user.id);

    const dashB = await agentB.get("/api/dashboard/summary");
    expect(dashB.status).toBe(200);
    expect(dashB.body.data.greeting).toContain("Bob");
  });
});
