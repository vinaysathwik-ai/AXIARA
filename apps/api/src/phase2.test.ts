import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { zipSync, strToU8 } from "fflate";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { validatePdfBuffer } from "./modules/storage/pdf-validator.js";
import {
  clampOutlineCitations,
  chunkPagesForOutline,
} from "./modules/ai/outline-extractor.service.js";
import {
  parseDocAiZipToPages,
  parseResultsJsonToPages,
  splitMarkdownIntoPages,
} from "./modules/ai/sarvam-doc-ai.service.js";
import { extractJsonFromText } from "./modules/ai/sarvam-llm.service.js";

const app = createApp();
const runId = Date.now();
const userA = {
  name: "Doc Owner",
  email: `owner.${runId}@axiara.test`,
  password: "StrongPassword123",
};
const userB = {
  name: "Other User",
  email: `other.${runId}@axiara.test`,
  password: "StrongPassword456",
};

const minimalPdf = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n%%EOF\n",
  "utf8",
);

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.user.deleteMany({
    where: { email: { in: [userA.email, userB.email] } },
  });
  await prisma.$disconnect();
});

describe("Phase 2 Unit Tests: PDF Validator, AI Parsing & Citations", () => {
  it("accepts a valid PDF header and rejects spoofed non-PDF files", () => {
    const valid = validatePdfBuffer(
      minimalPdf,
      "Lecture_01_Arrays.pdf",
      "application/pdf",
    );
    expect(valid.titleSuggestion).toBe("Lecture 01 Arrays");
    expect(valid.sha256).toHaveLength(64);

    expect(() =>
      validatePdfBuffer(
        Buffer.from("not a pdf at all"),
        "fake.pdf",
        "application/pdf",
      ),
    ).toThrow(/integrity check failed/i);
  });

  it("clamps fabricated page numbers out of AI outline citations", () => {
    const clamped = clampOutlineCitations(
      {
        document_title: "Data Structures",
        chapters: [
          {
            title: "Chapter 1: Arrays",
            summary: "Basics",
            source_page_start: 1,
            source_page_end: 99, // fabricated
            topics: [
              { title: "Memory Layout", source_pages: [1, 2, 42] },
            ],
          },
        ],
      },
      new Set([1, 2, 3]),
    );
    expect(clamped.chapters[0]?.topics[0]?.source_pages).toEqual([1, 2]);
    expect(clamped.chapters[0]?.source_page_end).toBe(2);
  });

  it("chunks large documents into bounded sections for map-reduce extraction", () => {
    const pages = Array.from({ length: 6 }, (_, i) => ({
      pageNumber: i + 1,
      contentMarkdown: "A".repeat(200),
      hasTables: false,
      hasDiagrams: false,
      extractionQuality: 1,
    }));
    const chunks = chunkPagesForOutline(pages, 500);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.flat().map((p) => p.pageNumber)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("parses fenced JSON, markdown page breaks, and Sarvam Doc AI ZIP exports", () => {
    expect(extractJsonFromText("```json\n{\"ok\":true}\n```")).toBe('{"ok":true}');

    const mdPages = splitMarkdownIntoPages(
      "# Intro\nPage one\n<!-- page 2 -->\n# Arrays\n| a | b |\n| - | - |\n| 1 | 2 |",
    );
    expect(mdPages).toHaveLength(2);
    expect(mdPages[1]?.pageNumber).toBe(2);
    expect(mdPages[1]?.hasTables).toBe(true);

    const zipped = zipSync({
      "sample/metadata/page_001.json": strToU8(
        JSON.stringify({ page_number: 1, markdown: "# Title\nHello world from page one." }),
      ),
      "sample/metadata/page_002.json": strToU8(
        JSON.stringify({ page_number: 2, markdown: "Figure 1 shows binary search tree." }),
      ),
    });
    const parsedZip = parseDocAiZipToPages(Buffer.from(zipped));
    expect(parsedZip).toHaveLength(2);
    expect(parsedZip[0]?.contentMarkdown).toContain("Hello world");
    expect(parsedZip[1]?.hasDiagrams).toBe(true);

    // Real live Sarvam Document AI /results shape (documents[0].pages[].blocks[])
    const liveShape = parseResultsJsonToPages({
      job_id: "01a2b0c0-test",
      type: "digitise",
      status: "completed",
      documents: [
        {
          filename: "axiara_ping.pdf",
          page_count: 1,
          status: "completed",
          pages: [
            {
              page_num: 1,
              status: "completed",
              blocks: [
                { text: "Body paragraph.", layout_tag: "paragraph", reading_order: 2 },
                { text: "Chapter 1", layout_tag: "section_header", reading_order: 1 },
                { text: "Figure 1", layout_tag: "figure", reading_order: 3 },
              ],
            },
          ],
        },
      ],
    });
    expect(liveShape).toHaveLength(1);
    expect(liveShape[0]?.pageNumber).toBe(1);
    expect(liveShape[0]?.contentMarkdown).toBe("## Chapter 1\n\nBody paragraph.\n\nFigure 1");
    expect(liveShape[0]?.hasDiagrams).toBe(true);
  });
});

describe("Phase 2 API Integration: Upload, S3, Isolation, Outline & Delete", () => {
  it("uploads PDF to S3, enforces user isolation, edits & approves outline, and deletes cleanly", async () => {
    const agentA = request.agent(app);
    const agentB = request.agent(app);

    expect((await agentA.post("/api/auth/register").send(userA)).status).toBe(201);
    expect((await agentB.post("/api/auth/register").send(userB)).status).toBe(201);

    // Reject spoofed file with .pdf extension
    const spoof = await agentA
      .post("/api/documents")
      .attach("file", Buffer.from("plain text pretending to be pdf"), {
        filename: "spoof.pdf",
        contentType: "application/pdf",
      });
    expect(spoof.status).toBe(400);

    // Upload valid PDF to SeaweedFS S3
    const upload = await agentA
      .post("/api/documents")
      .field("title", "Data Structures Notes")
      .attach("file", minimalPdf, {
        filename: "ds_notes.pdf",
        contentType: "application/pdf",
      });
    expect(upload.status).toBe(201);
    const docId = upload.body.data.document.id as string;
    expect(upload.body.data.document.title).toBe("Data Structures Notes");
    expect(upload.body.data.document.processingStatus).toBe("UPLOADED");

    // User A can list & inspect document (with short-lived signed URL)
    const listA = await agentA.get("/api/documents");
    expect(listA.status).toBe(200);
    expect(listA.body.data.documents).toHaveLength(1);
    expect(listA.body.meta.total).toBe(1);

    const detailA = await agentA.get(`/api/documents/${docId}`);
    expect(detailA.status).toBe(200);
    expect(detailA.body.data.document.signedPdfUrl).toContain("X-Amz-Signature");

    // User B MUST NOT see or modify User A's document
    expect((await agentB.get(`/api/documents/${docId}`)).status).toBe(404);
    expect(
      (await agentB.patch(`/api/documents/${docId}`).send({ title: "Hijacked" })).status,
    ).toBe(404);
    expect((await agentB.get(`/api/documents/${docId}/outline`)).status).toBe(404);
    expect((await agentB.delete(`/api/documents/${docId}`)).status).toBe(404);

    // Rename document
    const rename = await agentA
      .patch(`/api/documents/${docId}`)
      .send({ title: "Data Structures & Algorithms" });
    expect(rename.status).toBe(200);
    expect(rename.body.data.document.title).toBe("Data Structures & Algorithms");

    // Create, edit, reorder, move topic across chapters, and approve outline
    const saveDraft = await agentA
      .patch(`/api/documents/${docId}/outline`)
      .send({
        chapters: [
          {
            title: "Chapter 1: Foundations",
            summary: "Core concepts",
            orderIndex: 0,
            sourcePageStart: 1,
            sourcePageEnd: 3,
            topics: [
              { title: "What are Data Structures?", orderIndex: 0, sourcePages: [1] },
              { title: "Binary Search", orderIndex: 1, sourcePages: [2] },
            ],
          },
          {
            title: "Chapter 2: Arrays",
            orderIndex: 1,
            topics: [],
          },
        ],
        approve: false,
      });
    expect(saveDraft.status).toBe(200);
    expect(saveDraft.body.data.outlineStatus).toBe("DRAFT");
    const ch1 = saveDraft.body.data.chapters[0];
    const ch2 = saveDraft.body.data.chapters[1];
    const binarySearchTopicId = ch1.topics[1].id as string;

    // Move "Binary Search" into Chapter 2 while preserving its topic ID, then approve
    const approved = await agentA
      .patch(`/api/documents/${docId}/outline`)
      .send({
        chapters: [
          {
            id: ch1.id,
            title: "Chapter 1: Foundations",
            orderIndex: 0,
            topics: [
              {
                id: ch1.topics[0].id,
                title: "What are Data Structures?",
                orderIndex: 0,
                sourcePages: [1],
              },
            ],
          },
          {
            id: ch2.id,
            title: "Chapter 2: Search & Arrays",
            orderIndex: 1,
            topics: [
              {
                id: binarySearchTopicId,
                title: "Binary Search (Moved)",
                orderIndex: 0,
                sourcePages: [2],
              },
            ],
          },
        ],
        approve: true,
      });
    expect(approved.status).toBe(200);
    expect(approved.body.data.outlineStatus).toBe("APPROVED");
    expect(approved.body.data.chapters[1].topics[0].id).toBe(binarySearchTopicId);

    // Dashboard summary reflects the newly approved topics from real PostgreSQL!
    const dashA = await agentA.get("/api/dashboard/summary");
    expect(dashA.status).toBe(200);
    expect(dashA.body.data.stats.documentsCount).toBe(1);
    expect(dashA.body.data.stats.topicsTotal).toBe(2);
    expect(dashA.body.data.pendingTopics).toHaveLength(2);

    // Delete document cleans DB & S3 object
    const del = await agentA.delete(`/api/documents/${docId}`);
    expect(del.status).toBe(200);
    expect(del.body.data.deleted).toBe(true);
    expect(del.body.data.storageCleaned).toBe(true);
    expect((await agentA.get(`/api/documents/${docId}`)).status).toBe(404);
  });
});
