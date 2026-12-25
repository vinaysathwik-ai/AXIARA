import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import {
  detailedRevisionContentSchema,
  quickRevisionContentSchema,
} from "@axiara/shared";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import {
  buildRevisionPrintHtml,
  escapeHtml,
  renderHtmlToPdfBuffer,
} from "./modules/revisions/pdf-export.service.js";
import { buildBulbulTtsPayload } from "./modules/ai/tts.service.js";
import { deleteObject } from "./modules/storage/s3.service.js";

const app = createApp();
const runId = Date.now();
const userA = {
  name: "Rev Alice",
  email: `rev.alice.${runId}@axiara.test`,
  password: "StrongPassword123",
};
const userB = {
  name: "Rev Bob",
  email: `rev.bob.${runId}@axiara.test`,
  password: "StrongPassword456",
};

const sampleQuick = quickRevisionContentSchema.parse({
  mode: "QUICK",
  title: "Algorithms Quick Revision v1",
  overview: "Compact summary of searching concepts and time complexities.",
  definitions: [
    { term: "Binary Search", definition: "Halves a sorted array each iteration." },
  ],
  key_points: ["Input must be sorted.", "Worst-case O(log n) time."],
  formulas: [{ label: "Midpoint", value: "mid = low + (high - low) / 2" }],
  key_examples: [{ title: "Dictionary", explanation: "Open near the middle." }],
  comparisons: [
    {
      title: "Linear vs Binary",
      items: [
        { concept: "Linear Search", summary: "O(n), works on unsorted data." },
        { concept: "Binary Search", summary: "O(log n), requires sorted data." },
      ],
    },
  ],
  user_notes_highlights: [
    {
      topic_title: "Binary Search",
      kind: "DEFINITION",
      content: "My note: watch for <script>alert(1)</script> escaping!",
    },
  ],
  source_references: [{ page: 2 }],
});

describe("Phase 4 Unit Tests: Revision Contracts, Escaping, TTS & Chromium PDF", () => {
  it("validates Quick & Detailed revision contracts and escapes untrusted HTML", () => {
    const detailed = detailedRevisionContentSchema.parse({
      mode: "DETAILED",
      title: "Algorithms Detailed v1",
      overview: "Full chapter review.",
      chapters: [
        {
          chapter_title: "Searching",
          summary: "Search algorithms",
          topics: [
            {
              topic_title: "Binary Search",
              definition: "Divide-and-conquer search.",
              explanation: "Checks mid and discards half.",
              source_references: [{ page: 2 }],
            },
          ],
        },
      ],
      source_references: [{ page: 2 }],
    });
    expect(detailed.chapters[0]?.topics[0]?.topic_title).toBe("Binary Search");
    expect(escapeHtml("<b>x</b> & 'y'")).toBe("&lt;b&gt;x&lt;/b&gt; &amp; &#39;y&#39;");

    const html = buildRevisionPrintHtml({
      documentTitle: "Algorithms",
      revisionTitle: sampleQuick.title,
      mode: "QUICK",
      version: 1,
      createdAt: new Date("2026-12-25T10:00:00.000Z"),
      content: sampleQuick,
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("formats Bulbul TTS payload within the 2,500-char limit", () => {
    const payload = buildBulbulTtsPayload({
      text: "Hello learner. Binary search halves the array.",
      languageCode: "en-IN",
    });
    expect(payload.model).toBe("bulbul:v3");
    expect(payload.language_code).toBe("en-IN");
    expect(payload.speaker).toBe("shubh");
  });

  it("renders a real paginated PDF binary via headless Chromium (Playwright)", async () => {
    const html = buildRevisionPrintHtml({
      documentTitle: "Algorithms",
      revisionTitle: sampleQuick.title,
      mode: "QUICK",
      version: 1,
      createdAt: new Date("2026-12-25T10:00:00.000Z"),
      content: sampleQuick,
    });
    const pdfBuf = await renderHtmlToPdfBuffer(html);
    expect(pdfBuf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(pdfBuf.length).toBeGreaterThan(5_000);
  }, 30_000);
});

describe("Phase 4 API Integration: Revision History, PDF Export, Schedules & Isolation", () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: [userA.email, userB.email] } },
    });
    await prisma.$disconnect();
  });

  it("exports revision PDF to S3 with signed URL, preserves v1/v2 history, syncs schedules to Dashboard/Calendar, and enforces isolation", async () => {
    const agentA = request.agent(app);
    const agentB = request.agent(app);

    const regA = await agentA.post("/api/auth/register").send(userA);
    expect(regA.status).toBe(201);
    const userAId = regA.body.data.user.id as string;
    expect((await agentB.post("/api/auth/register").send(userB)).status).toBe(201);

    const doc = await prisma.document.create({
      data: {
        userId: userAId,
        title: "Algorithms Handbook",
        originalFilename: "algos.pdf",
        storageKey: `users/${userAId}/docs/p4-${runId}/source.pdf`,
        fileSizeBytes: 2048,
        pageCount: 2,
        processingStatus: "READY",
        outlineStatus: "APPROVED",
      },
    });

    // Seed v1 and v2 READY revisions directly (since SARVAM_API_KEY may be empty)
    const rev1 = await prisma.revision.create({
      data: {
        userId: userAId,
        documentId: doc.id,
        scope: "DOCUMENT",
        scopeId: doc.id,
        mode: "QUICK",
        version: 1,
        title: "Algorithms Handbook (Quick v1)",
        status: "READY",
        contentJson: JSON.parse(JSON.stringify(sampleQuick)),
      },
    });
    const rev2 = await prisma.revision.create({
      data: {
        userId: userAId,
        documentId: doc.id,
        scope: "DOCUMENT",
        scopeId: doc.id,
        mode: "QUICK",
        version: 2,
        title: "Algorithms Handbook (Quick v2)",
        status: "READY",
        contentJson: JSON.parse(JSON.stringify(sampleQuick)),
      },
    });

    // Detail returns both sibling versions (history preserved)
    const detailA = await agentA.get(`/api/revisions/${rev2.id}`);
    expect(detailA.status).toBe(200);
    expect(detailA.body.data.revision.versions.map((v: { version: number }) => v.version)).toEqual([2, 1]);

    // Real Chromium PDF export -> uploads to SeaweedFS S3 -> returns 5-min signed URL
    const exp = await agentA.post(`/api/revisions/${rev1.id}/export`);
    expect(exp.status).toBe(200);
    expect(exp.body.data.signedPdfUrl).toContain("X-Amz-Signature");
    expect(exp.body.data.fileSizeBytes).toBeGreaterThan(5_000);
    const exportedKey = exp.body.data.storageKey as string;

    // Cross-user isolation on revisions & export
    expect((await agentB.get(`/api/revisions/${rev1.id}`)).status).toBe(404);
    expect((await agentB.post(`/api/revisions/${rev1.id}/export`)).status).toBe(404);

    // Revision scheduling -> Dashboard reminders & Study Calendar sync
    const sched = await agentA.post("/api/revision-schedules").send({
      documentId: doc.id,
      revisionId: rev1.id,
      scheduledFor: "2026-12-28",
      notes: "Review comparisons",
    });
    expect(sched.status).toBe(201);
    const scheduleId = sched.body.data.schedule.id as string;

    expect((await agentB.patch(`/api/revision-schedules/${scheduleId}`).send({ status: "COMPLETED" })).status).toBe(404);
    expect((await agentB.delete(`/api/revision-schedules/${scheduleId}`)).status).toBe(404);

    const dash = await agentA.get("/api/dashboard/summary");
    expect(dash.status).toBe(200);
    expect(dash.body.data.revisionReminders).toHaveLength(1);

    const cal = await agentA.get("/api/calendar?month=2026-12");
    expect(cal.status).toBe(200);
    const dec28 = cal.body.data.days.find((d: { date: string }) => d.date === "2026-12-28");
    expect(dec28?.revisionsScheduledCount).toBe(1);

    // Mark completed & verify library overview includes revisions
    const done = await agentA
      .patch(`/api/revision-schedules/${scheduleId}`)
      .send({ status: "COMPLETED" });
    expect(done.status).toBe(200);
    expect(done.body.data.schedule.completedAt).toBeTruthy();

    const overview = await agentA.get("/api/library/overview");
    expect(overview.status).toBe(200);
    expect(overview.body.data.revisions).toHaveLength(2);

    // Missing SARVAM_API_KEY fails cleanly on live TTS & Revision generation (no fakes)
    if (!process.env.SARVAM_API_KEY?.trim()) {
      expect(
        (await agentA.post("/api/ai/tts").send({ text: "Hello", languageCode: "en-IN" })).status,
      ).toBe(503);
      expect(
        (await agentA.post("/api/revisions").send({ documentId: doc.id, scope: "DOCUMENT", mode: "QUICK" })).status,
      ).toBe(503);
    }

    // Cleanup S3 export & schedule
    await deleteObject(exportedKey).catch(() => {});
    expect((await agentA.delete(`/api/revision-schedules/${scheduleId}`)).status).toBe(200);
  }, 30_000);
});
