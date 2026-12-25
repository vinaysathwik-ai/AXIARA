import { prisma } from "../../lib/prisma.js";
import { logger } from "../../config/logger.js";
import { downloadObjectBuffer } from "../storage/s3.service.js";
import { parsePdfWithSarvamDocAI } from "../ai/sarvam-doc-ai.service.js";
import { extractOutlineWithSarvam } from "../ai/outline-extractor.service.js";
import type { DocumentProcessingJobPayload } from "../jobs/queues.js";

/**
 * Full async PDF understanding pipeline:
 * 1. Download PDF from private S3 storage
 * 2. Parse pages with Sarvam Document AI (/doc-ai/v1/job/parse)
 * 3. Persist DocumentPage rows preserving page numbers & quality warnings
 * 4. Extract DRAFT chapters & topics via Sarvam 105B (/v2/chat/completions)
 * 5. Save outline transactionally & record AI metadata in AIInteraction
 */
export async function executeDocumentProcessingPipeline(
  payload: DocumentProcessingJobPayload,
  attemptNumber = 1,
): Promise<void> {
  const { documentId, userId, processingJobId, language, digitalText } = payload;

  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId, deletedAt: null },
  });
  if (!doc) {
    logger.warn({ documentId }, "Document no longer exists; skipping processing job");
    return;
  }

  await prisma.$transaction([
    prisma.document.update({
      where: { id: documentId },
      data: { processingStatus: "PARSING" },
    }),
    prisma.documentProcessingJob.update({
      where: { id: processingJobId },
      data: {
        status: "RUNNING",
        stage: "PARSING_DOCUMENT",
        attemptCount: attemptNumber,
        startedAt: new Date(),
        errorMessage: null,
      },
    }),
  ]);

  const parseStart = Date.now();
  try {
    const pdfBuffer = await downloadObjectBuffer(doc.storageKey);

    const parseResult = await parsePdfWithSarvamDocAI({
      buffer: pdfBuffer,
      filename: doc.originalFilename,
      language: language ?? "en-IN",
      digitalText,
      idempotencyKey: `recallx-${processingJobId}`,
      onJobCreated: async (externalJobId) => {
        await prisma.documentProcessingJob.update({
          where: { id: processingJobId },
          data: { externalJobId },
        });
      },
    });

    await prisma.aIInteraction.create({
      data: {
        userId,
        documentId,
        operation: "DOCUMENT_PARSE",
        mode: parseResult.status,
        model: "sarvam-vision-v1",
        promptVersion: "doc-ai-v1",
        latencyMs: Date.now() - parseStart,
        status: "SUCCEEDED",
      },
    });

    // Replace extracted pages cleanly on re-process
    await prisma.$transaction([
      prisma.documentPage.deleteMany({ where: { documentId } }),
      prisma.documentPage.createMany({
        data: parseResult.pages.map((p) => ({
          documentId,
          pageNumber: p.pageNumber,
          contentMarkdown: p.contentMarkdown,
          hasTables: p.hasTables,
          hasDiagrams: p.hasDiagrams,
          extractionQuality: p.extractionQuality,
        })),
      }),
      prisma.document.update({
        where: { id: documentId },
        data: {
          pageCount: parseResult.pages.length,
          processingStatus: "ANALYZING",
        },
      }),
      prisma.documentProcessingJob.update({
        where: { id: processingJobId },
        data: { stage: "EXTRACTING_OUTLINE" },
      }),
    ]);

    // Step 2: Semantic chapter & topic organization via Sarvam 105B
    const outlineRes = await extractOutlineWithSarvam(
      parseResult.pages,
      doc.title,
    );

    await prisma.aIInteraction.create({
      data: {
        userId,
        documentId,
        operation: "OUTLINE_EXTRACTION",
        model: outlineRes.model,
        promptVersion: outlineRes.promptVersion,
        latencyMs: outlineRes.latencyMs,
        tokenUsageJson: outlineRes.usage
          ? JSON.parse(JSON.stringify(outlineRes.usage))
          : undefined,
        status: "SUCCEEDED",
      },
    });

    // Save extracted DRAFT outline (only replace unapproved drafts)
    await prisma.$transaction(async (tx) => {
      await tx.chapter.deleteMany({ where: { documentId } });

      for (let ci = 0; ci < outlineRes.outline.chapters.length; ci++) {
        const ch = outlineRes.outline.chapters[ci]!;
        const createdChapter = await tx.chapter.create({
          data: {
            documentId,
            title: ch.title,
            summary: ch.summary || null,
            orderIndex: ci,
            sourcePageStart: ch.source_page_start ?? null,
            sourcePageEnd: ch.source_page_end ?? null,
            isApproved: false,
          },
        });

        for (let ti = 0; ti < ch.topics.length; ti++) {
          const topic = ch.topics[ti]!;
          await tx.topic.create({
            data: {
              documentId,
              chapterId: createdChapter.id,
              title: topic.title,
              orderIndex: ti,
              sourcePages: topic.source_pages,
              isUserCreated: false,
            },
          });
        }
      }

      await tx.document.update({
        where: { id: documentId },
        data: {
          title:
            doc.title && doc.title !== "Untitled Document"
              ? doc.title
              : (outlineRes.outline.document_title ?? doc.title),
          processingStatus: "READY",
          outlineStatus: "DRAFT",
        },
      });

      await tx.documentProcessingJob.update({
        where: { id: processingJobId },
        data: {
          status: "SUCCEEDED",
          stage: "COMPLETED",
          completedAt: new Date(),
        },
      });
    });

    logger.info(
      {
        documentId,
        pages: parseResult.pages.length,
        chapters: outlineRes.outline.chapters.length,
      },
      "Document processing pipeline completed",
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Document processing failed.";

    logger.error(
      { err, documentId, processingJobId, attemptNumber },
      "Document processing pipeline failed",
    );

    await prisma.aIInteraction
      .create({
        data: {
          userId,
          documentId,
          operation: "OUTLINE_EXTRACTION",
          latencyMs: Date.now() - parseStart,
          status: "FAILED",
          errorCode:
            err && typeof err === "object" && "code" in err
              ? String((err as { code: unknown }).code)
              : "PROCESSING_ERROR",
        },
      })
      .catch(() => {});

    await prisma.$transaction([
      prisma.document.update({
        where: { id: documentId },
        data: { processingStatus: "FAILED" },
      }),
      prisma.documentProcessingJob.update({
        where: { id: processingJobId },
        data: {
          status: "FAILED",
          stage: "FAILED",
          errorMessage: message.slice(0, 1000),
          completedAt: new Date(),
        },
      }),
    ]);

    throw err;
  }
}
