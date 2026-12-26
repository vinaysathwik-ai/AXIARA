import crypto from "node:crypto";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { hashSessionToken } from "./modules/auth/auth.service.js";
import { deleteObject } from "./modules/storage/s3.service.js";

const app = createApp();

describe("Phase 5 Security & Hardening Checks (No DB required)", () => {
  it("sets Helmet security headers, hides x-powered-by, and attaches x-request-id", async () => {
    const res = await request(app).get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-request-id"]).toBeTruthy();
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.body.meta.requestId).toBe(res.headers["x-request-id"]);
  });

  it("enforces CORS allowlist (allows configured origin, denies unknown origin)", async () => {
    const allowed = await request(app)
      .get("/api/does-not-exist")
      .set("Origin", "http://localhost:5173");
    expect(allowed.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173",
    );
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");

    const denied = await request(app)
      .get("/api/does-not-exist")
      .set("Origin", "https://evil.example.com");
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rejects malformed JSON bodies cleanly without leaking stack traces", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{invalid-json");
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });

  it("protects every private Phase 1–4 route group with 401 when unauthenticated", async () => {
    const protectedEndpoints: Array<{ method: "get" | "post" | "patch" | "delete"; path: string }> = [
      { method: "get", path: "/api/auth/me" },
      { method: "patch", path: "/api/users/me" },
      { method: "get", path: "/api/dashboard/summary" },
      { method: "get", path: "/api/calendar" },
      { method: "get", path: "/api/documents" },
      { method: "post", path: "/api/documents" },
      { method: "get", path: "/api/documents/fake/outline" },
      { method: "get", path: "/api/documents/fake/progress" },
      { method: "get", path: "/api/topics/fake" },
      { method: "post", path: "/api/topics/fake/generate-lesson" },
      { method: "post", path: "/api/topics/fake/notes" },
      { method: "patch", path: "/api/notes/fake" },
      { method: "delete", path: "/api/diagrams/fake" },
      { method: "post", path: "/api/ai/ask" },
      { method: "post", path: "/api/ai/evaluate" },
      { method: "post", path: "/api/ai/tts" },
      { method: "get", path: "/api/library/overview" },
      { method: "get", path: "/api/revisions" },
      { method: "post", path: "/api/revisions" },
      { method: "post", path: "/api/revisions/fake/export" },
      { method: "get", path: "/api/revision-schedules" },
      { method: "post", path: "/api/revision-schedules" },
    ];

    for (const ep of protectedEndpoints) {
      const res = await request(app)[ep.method](ep.path).send({});
      expect(
        res.status,
        `Expected 401 for ${ep.method.toUpperCase()} ${ep.path}, got ${res.status}`,
      ).toBe(401);
    }
  });

  it("hashes session tokens deterministically with SHA-256 (never stores raw cookie token)", () => {
    const raw = crypto.randomBytes(32).toString("base64url");
    const hash = hashSessionToken(raw);
    expect(hash).toHaveLength(64);
    expect(hash).not.toBe(raw);
    expect(hash).toBe(hashSessionToken(raw));
  });

  it("includes rate-limit headers on API routes", async () => {
    const res = await request(app).get("/api/documents");
    expect(res.headers["ratelimit-limit"]).toBeTruthy();
  });

  it("exposes readiness checks without leaking SARVAM_API_KEY", async () => {
    const res = await request(app).get("/api/ready");
    expect([200, 503]).toContain(res.status);
    expect(res.body.data.checks).toHaveProperty("database");
    expect(res.body.data.checks).toHaveProperty("redis");
    expect(typeof res.body.data.checks.sarvamConfigured).toBe("boolean");
    expect(JSON.stringify(res.body)).not.toContain("api-subscription-key");
  });
});

// Full E2E user journey requires Docker Postgres + SeaweedFS S3 running
const hasDb = await prisma.$connect().then(
  () => true,
  () => false,
);

describe.skipIf(!hasDb)(
  "Phase 5 Full E2E Journey (Register → Upload → Outline → Learn → Notes → Complete → Revise → Export PDF → Schedule → Re-login)",
  () => {
    const runId = Date.now();
    const user = {
      name: "E2E Learner",
      email: `e2e.${runId}@axiara.test`,
      password: "StrongE2EPassword123",
    };
    const minimalPdf = Buffer.from(
      "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n%%EOF\n",
      "utf8",
    );

    beforeAll(async () => {
      await prisma.$connect();
    });

    afterAll(async () => {
      await prisma.user.deleteMany({ where: { email: user.email } });
      await prisma.$disconnect();
    });

    it("persists the complete learning lifecycle across logout and re-login", async () => {
      const agent = request.agent(app);

      // 1. Register
      const reg = await agent.post("/api/auth/register").send(user);
      expect(reg.status).toBe(201);
      const userId = reg.body.data.user.id as string;

      // Confirm DB stores only hashed session token
      const setCookie = reg.headers["set-cookie"]?.[0] ?? "";
      const tokenMatch = setCookie.match(/axiara_session=([^;]+)/);
      expect(tokenMatch?.[1]).toBeTruthy();
      const rawToken = decodeURIComponent(tokenMatch![1]!);
      const dbSession = await prisma.session.findUnique({
        where: { tokenHash: hashSessionToken(rawToken) },
      });
      expect(dbSession).not.toBeNull();
      expect(dbSession?.tokenHash).not.toBe(rawToken);

      // 2. Upload PDF
      const up = await agent
        .post("/api/documents")
        .field("title", "OS Concepts")
        .attach("file", minimalPdf, {
          filename: "os_concepts.pdf",
          contentType: "application/pdf",
        });
      expect(up.status).toBe(201);
      const docId = up.body.data.document.id as string;

      // 3. Approve outline
      const outline = await agent
        .patch(`/api/documents/${docId}/outline`)
        .send({
          approve: true,
          chapters: [
            {
              title: "Chapter 1: Processes",
              orderIndex: 0,
              topics: [{ title: "Process Scheduling", orderIndex: 0, sourcePages: [1] }],
            },
          ],
        });
      expect(outline.status).toBe(200);
      const topicId = outline.body.data.chapters[0].topics[0].id as string;

      // 4. Add personal note & mark topic completed
      expect(
        (await agent.post(`/api/topics/${topicId}/notes`).send({ kind: "DEFINITION", content: "Decides which process runs next." })).status,
      ).toBe(201);
      expect(
        (await agent.patch(`/api/topics/${topicId}/progress`).send({ status: "COMPLETED" })).status,
      ).toBe(200);

      // 5. Create revision record (seeded READY since SARVAM_API_KEY may be unset) & export PDF
      const rev = await prisma.revision.create({
        data: {
          userId,
          documentId: docId,
          scope: "DOCUMENT",
          scopeId: docId,
          mode: "QUICK",
          version: 1,
          title: "OS Concepts (Quick v1)",
          status: "READY",
          contentJson: {
            mode: "QUICK",
            title: "OS Concepts (Quick v1)",
            overview: "Core process scheduling review.",
            definitions: [{ term: "Scheduling", definition: "Selecting the next ready process." }],
            key_points: ["Maximizes CPU utilization."],
            formulas: [],
            key_examples: [],
            comparisons: [],
            diagrams: [],
            user_notes_highlights: [
              { topic_title: "Process Scheduling", kind: "DEFINITION", content: "Decides which process runs next." },
            ],
            source_references: [{ page: 1 }],
          },
        },
      });

      const exp = await agent.post(`/api/revisions/${rev.id}/export`);
      expect(exp.status).toBe(200);
      const exportedKey = exp.body.data.storageKey as string;

      // 6. Schedule revision
      expect(
        (await agent.post("/api/revision-schedules").send({ documentId: docId, revisionId: rev.id, scheduledFor: "2026-12-30" })).status,
      ).toBe(201);

      // 7. Logout & re-login -> all learning artifacts persist!
      expect((await agent.post("/api/auth/logout")).status).toBe(200);
      expect((await agent.get("/api/auth/me")).status).toBe(401);

      expect(
        (await agent.post("/api/auth/login").send({ email: user.email, password: user.password })).status,
      ).toBe(200);

      const dash = await agent.get("/api/dashboard/summary");
      expect(dash.status).toBe(200);
      expect(dash.body.data.stats.documentsCount).toBe(1);
      expect(dash.body.data.stats.topicsCompleted).toBe(1);
      expect(dash.body.data.stats.notesCount).toBe(1);
      expect(dash.body.data.stats.upcomingRevisionsCount).toBe(1);

      // Cleanup S3 export & document
      await deleteObject(exportedKey).catch(() => {});
      expect((await agent.delete(`/api/documents/${docId}`)).status).toBe(200);
    }, 30_000);
  },
);
