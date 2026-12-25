import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import {
  aiAskResponseSchema,
  aiFeedbackResponseSchema,
  aiLessonResponseSchema,
} from "@axiara/shared";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import {
  clampSourceReferences,
  rankDocumentPages,
} from "./modules/ai/retrieval.service.js";

const app = createApp();
const runId = Date.now();
const userA = {
  name: "Learner Alice",
  email: `learn.alice.${runId}@axiara.test`,
  password: "StrongPassword123",
};
const userB = {
  name: "Learner Bob",
  email: `learn.bob.${runId}@axiara.test`,
  password: "StrongPassword456",
};

describe("Phase 3 Unit Tests: Retrieval Ranking, Citations & AI Schemas", () => {
  it("ranks explicit page references, preferred pages, and keyword hits first", () => {
    const pages = [
      { pageNumber: 1, contentMarkdown: "Introduction to computer science." },
      { pageNumber: 5, contentMarkdown: "Sorting algorithms overview and comparison." },
      { pageNumber: 12, contentMarkdown: "Binary search divides a sorted array in half. Complexity is O(log n)." },
      { pageNumber: 13, contentMarkdown: "Binary search edge cases: overflow and duplicates." },
    ];

    const byTopic = rankDocumentPages({
      pages,
      queryText: "Explain binary search complexity",
      preferredPages: [12],
      maxPages: 2,
    });
    expect(byTopic.map((p) => p.pageNumber)).toEqual([12, 13]);

    const byExplicit = rankDocumentPages({
      pages,
      queryText: "Explain the diagram on page 5",
      preferredPages: [12],
      maxPages: 1,
    });
    expect(byExplicit[0]?.pageNumber).toBe(5);
  });

  it("drops fabricated page citations outside the retrieved context", () => {
    const cleaned = clampSourceReferences(
      [
        { page: 12, excerpt: "Binary search halves the range" },
        { page: 99, excerpt: "Invented page" },
        { page: 12, excerpt: "Binary search halves the range" },
      ],
      new Set([12, 13]),
    );
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0]?.page).toBe(12);
  });

  it("validates structured lesson, tutor Q&A, and feedback contracts", () => {
    const lesson = aiLessonResponseSchema.parse({
      topic: "Binary Search",
      simple_explanation: "Cut the sorted list in half each step.",
      formal_definition: "Search algorithm operating on sorted arrays in O(log n).",
      examples: [{ title: "Dictionary lookup", explanation: "Open in the middle." }],
      key_points: ["Requires sorted input"],
      complexities: [{ label: "Time", value: "O(log n)" }],
      visualization: null,
      source_references: [{ page: 12 }],
    });
    expect(lesson.topic).toBe("Binary Search");
    expect(lesson.formulas_or_technical).toEqual([]);

    const ask = aiAskResponseSchema.parse({
      answer: "Binary search needs sorted data.",
      source_based_information: ["Sorted array requirement (p. 12)"],
      supplementary_information: [],
      source_references: [{ page: 12 }],
      limitations: [],
    });
    expect(ask.source_references[0]?.page).toBe(12);

    const fb = aiFeedbackResponseSchema.parse({
      understood_correctly: ["Halving the search space"],
      missing_information: ["Mentioned sorted input precondition"],
      incorrect_or_unclear: [],
      improvement_suggestions: ["State worst-case O(log n)."],
      possible_improved_explanation: "Binary search repeatedly halves a sorted array.",
      source_references: [{ page: 12 }],
    });
    expect(fb.understood_correctly).toHaveLength(1);
  });
});

// Integration tests require Docker PostgreSQL to be running
const hasDb = await prisma.$connect().then(
  () => true,
  () => false,
);

describe.skipIf(!hasDb)(
  "Phase 3 API Integration: Workspace, Notes, Diagrams, Progress & Isolation",
  () => {
    beforeAll(async () => {
      await prisma.$connect();
    });

    afterAll(async () => {
      await prisma.user.deleteMany({
        where: { email: { in: [userA.email, userB.email] } },
      });
      await prisma.$disconnect();
    });

    it("manages topic workspace, autosaved notes, diagrams, progress rollup, library tabs, and cross-user isolation", async () => {
      const agentA = request.agent(app);
      const agentB = request.agent(app);

      const regA = await agentA.post("/api/auth/register").send(userA);
      expect(regA.status).toBe(201);
      const userAId = regA.body.data.user.id as string;
      expect((await agentB.post("/api/auth/register").send(userB)).status).toBe(201);

      // Seed a document with approved chapters/topics & extracted pages directly in DB
      const doc = await prisma.document.create({
        data: {
          userId: userAId,
          title: "Algorithms Textbook",
          originalFilename: "algorithms.pdf",
          storageKey: `users/${userAId}/docs/test-${runId}/source.pdf`,
          fileSizeBytes: 1234,
          pageCount: 2,
          processingStatus: "READY",
          outlineStatus: "APPROVED",
          pages: {
            create: [
              { pageNumber: 1, contentMarkdown: "Introduction to searching." },
              {
                pageNumber: 2,
                contentMarkdown: "Binary search runs in O(log n) on sorted arrays.",
              },
            ],
          },
          chapters: {
            create: {
              title: "Chapter 1: Searching",
              orderIndex: 0,
              isApproved: true,
            },
          },
        },
        include: { chapters: true },
      });

      const chId = doc.chapters[0]!.id;
      const t1 = await prisma.topic.create({
        data: {
          documentId: doc.id,
          chapterId: chId,
          title: "Linear Search",
          orderIndex: 0,
          sourcePages: [1],
        },
      });
      const t2 = await prisma.topic.create({
        data: {
          documentId: doc.id,
          chapterId: chId,
          title: "Binary Search",
          orderIndex: 1,
          sourcePages: [2],
        },
      });

      // Open topic workspace -> sets lastTopicId and returns prev/next navigation
      const ws = await agentA.get(`/api/topics/${t2.id}`);
      expect(ws.status).toBe(200);
      expect(ws.body.data.navigation.prevTopic.id).toBe(t1.id);
      expect(ws.body.data.navigation.nextTopic).toBeNull();

      // Create & update learner-owned note
      const noteCreate = await agentA
        .post(`/api/topics/${t2.id}/notes`)
        .send({ kind: "DEFINITION", content: "Halves sorted array." });
      expect(noteCreate.status).toBe(201);
      const noteId = noteCreate.body.data.note.id as string;

      const notePatch = await agentA
        .patch(`/api/notes/${noteId}`)
        .send({ content: "Repeatedly halves a sorted array until found." });
      expect(notePatch.status).toBe(200);

      // Save learner diagram
      const diagCreate = await agentA
        .post(`/api/topics/${t2.id}/diagrams`)
        .send({
          title: "Search Loop",
          format: "MERMAID",
          sourceData: "flowchart LR\n  Low --> Mid --> Found",
        });
      expect(diagCreate.status).toBe(201);
      const diagId = diagCreate.body.data.diagram.id as string;

      // Cross-user isolation: User B cannot touch Alice's topic, note, diagram, or AI context
      expect((await agentB.get(`/api/topics/${t2.id}`)).status).toBe(404);
      expect((await agentB.patch(`/api/notes/${noteId}`).send({ content: "hack" })).status).toBe(404);
      expect((await agentB.delete(`/api/notes/${noteId}`)).status).toBe(404);
      expect((await agentB.delete(`/api/diagrams/${diagId}`)).status).toBe(404);
      expect(
        (await agentB.post("/api/ai/ask").send({ documentId: doc.id, question: "test", mode: "DOCUMENT_ONLY" })).status,
      ).toBe(404);

      // Missing SARVAM_API_KEY fails transparently (503) instead of faking responses
      if (!process.env.SARVAM_API_KEY?.trim()) {
        const gen = await agentA
          .post(`/api/topics/${t2.id}/generate-lesson`)
          .send({ depth: "STANDARD" });
        expect(gen.status).toBe(503);
      }

      // Mark topic COMPLETED and verify progress rollup + Dashboard + Library overview + Calendar
      const progPatch = await agentA
        .patch(`/api/topics/${t2.id}/progress`)
        .send({ status: "COMPLETED" });
      expect(progPatch.status).toBe(200);
      expect(progPatch.body.data.progress.completedAt).toBeTruthy();

      const rollup = await agentA.get(`/api/documents/${doc.id}/progress`);
      expect(rollup.status).toBe(200);
      expect(rollup.body.data.lastTopicId).toBe(t2.id);
      expect(rollup.body.data.topicsTotal).toBe(2);
      expect(rollup.body.data.topicsCompleted).toBe(1);
      expect(rollup.body.data.progressPercent).toBe(50);

      const overview = await agentA.get("/api/library/overview");
      expect(overview.status).toBe(200);
      expect(overview.body.data.sessions).toHaveLength(1);
      expect(overview.body.data.notes).toHaveLength(1);
      expect(overview.body.data.completedTopics).toHaveLength(1);

      const dash = await agentA.get("/api/dashboard/summary");
      expect(dash.status).toBe(200);
      expect(dash.body.data.stats.topicsCompleted).toBe(1);
      expect(dash.body.data.stats.notesCount).toBe(1);
      expect(dash.body.data.recentLessons[0]?.topicId).toBe(t2.id);

      // Cleanup note & diagram
      expect((await agentA.delete(`/api/diagrams/${diagId}`)).status).toBe(200);
      expect((await agentA.delete(`/api/notes/${noteId}`)).status).toBe(200);
    });
  },
);
