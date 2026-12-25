import type {
  DocumentOutlineDTO,
  UpdateOutlineInput,
} from "@recallx/shared";
import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";

export async function getDocumentOutline(
  userId: string,
  documentId: string,
): Promise<DocumentOutlineDTO> {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId, deletedAt: null },
    include: {
      chapters: {
        orderBy: { orderIndex: "asc" },
        include: {
          topics: {
            orderBy: { orderIndex: "asc" },
          },
        },
      },
    },
  });

  if (!doc) {
    throw new NotFoundError("Document not found.");
  }

  return {
    documentId: doc.id,
    documentTitle: doc.title,
    pageCount: doc.pageCount,
    outlineStatus: doc.outlineStatus,
    processingStatus: doc.processingStatus,
    chapters: doc.chapters.map((ch) => ({
      id: ch.id,
      title: ch.title,
      summary: ch.summary,
      orderIndex: ch.orderIndex,
      sourcePageStart: ch.sourcePageStart,
      sourcePageEnd: ch.sourcePageEnd,
      isApproved: ch.isApproved,
      topics: ch.topics.map((t) => ({
        id: t.id,
        chapterId: ch.id,
        title: t.title,
        orderIndex: t.orderIndex,
        sourcePages: t.sourcePages,
        isUserCreated: t.isUserCreated,
      })),
    })),
  };
}

/**
 * Transactional outline update preserving existing topic IDs (and their linked
 * notes/content/progress in Phases 3-4) whenever an existing topic ID is kept
 * or moved between chapters.
 */
export async function updateDocumentOutline(
  userId: string,
  documentId: string,
  input: UpdateOutlineInput,
): Promise<DocumentOutlineDTO> {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId, deletedAt: null },
    include: {
      chapters: { select: { id: true } },
      topics: { select: { id: true } },
    },
  });

  if (!doc) {
    throw new NotFoundError("Document not found.");
  }

  const existingChapterIds = new Set(doc.chapters.map((c) => c.id));
  const existingTopicIds = new Set(doc.topics.map((t) => t.id));
  const keptChapterIds = new Set<string>();
  const keptTopicIds = new Set<string>();
  const nextApproved = input.approve ? true : doc.outlineStatus === "APPROVED";

  await prisma.$transaction(async (tx) => {
    // 1. Upsert chapters in submitted order
    const chapterIdMap: string[] = [];
    for (let ci = 0; ci < input.chapters.length; ci++) {
      const ch = input.chapters[ci]!;
      if (ch.id && existingChapterIds.has(ch.id)) {
        keptChapterIds.add(ch.id);
        await tx.chapter.update({
          where: { id: ch.id },
          data: {
            title: ch.title,
            summary: ch.summary ?? null,
            orderIndex: ci,
            sourcePageStart: ch.sourcePageStart ?? null,
            sourcePageEnd: ch.sourcePageEnd ?? null,
            isApproved: nextApproved,
          },
        });
        chapterIdMap.push(ch.id);
      } else {
        const created = await tx.chapter.create({
          data: {
            documentId: doc.id,
            title: ch.title,
            summary: ch.summary ?? null,
            orderIndex: ci,
            sourcePageStart: ch.sourcePageStart ?? null,
            sourcePageEnd: ch.sourcePageEnd ?? null,
            isApproved: nextApproved,
          },
        });
        keptChapterIds.add(created.id);
        chapterIdMap.push(created.id);
      }
    }

    // 2. Upsert/move topics into their target chapters (preserving topic IDs!)
    for (let ci = 0; ci < input.chapters.length; ci++) {
      const ch = input.chapters[ci]!;
      const targetChapterId = chapterIdMap[ci]!;
      for (let ti = 0; ti < ch.topics.length; ti++) {
        const topic = ch.topics[ti]!;
        const validPages = doc.pageCount
          ? topic.sourcePages.filter((p) => p >= 1 && p <= doc.pageCount!)
          : topic.sourcePages;

        if (topic.id && existingTopicIds.has(topic.id)) {
          keptTopicIds.add(topic.id);
          await tx.topic.update({
            where: { id: topic.id },
            data: {
              chapterId: targetChapterId,
              title: topic.title,
              orderIndex: ti,
              sourcePages: validPages,
            },
          });
        } else {
          const created = await tx.topic.create({
            data: {
              documentId: doc.id,
              chapterId: targetChapterId,
              title: topic.title,
              orderIndex: ti,
              sourcePages: validPages,
              isUserCreated: true,
            },
          });
          keptTopicIds.add(created.id);
        }
      }
    }

    // 3. Remove topics no longer present (before removing chapters)
    const topicsToDelete = Array.from(existingTopicIds).filter(
      (id) => !keptTopicIds.has(id),
    );
    if (topicsToDelete.length > 0) {
      await tx.topic.deleteMany({
        where: { id: { in: topicsToDelete }, documentId: doc.id },
      });
    }

    // 4. Remove chapters no longer present
    const chaptersToDelete = Array.from(existingChapterIds).filter(
      (id) => !keptChapterIds.has(id),
    );
    if (chaptersToDelete.length > 0) {
      await tx.chapter.deleteMany({
        where: { id: { in: chaptersToDelete }, documentId: doc.id },
      });
    }

    if (input.approve) {
      await tx.document.update({
        where: { id: doc.id },
        data: { outlineStatus: "APPROVED" },
      });
    }
  });

  return getDocumentOutline(userId, documentId);
}
