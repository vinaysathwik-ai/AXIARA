import type { LearningStatus, TopicProgressDTO } from "@axiara/shared";
import { prisma } from "../../lib/prisma.js";
import { getOwnedTopicOrThrow } from "../learning-content/learning-content.service.js";

export async function updateTopicProgress(
  userId: string,
  topicId: string,
  status: LearningStatus,
): Promise<TopicProgressDTO> {
  await getOwnedTopicOrThrow(userId, topicId);

  const now = new Date();
  const existing = await prisma.learningProgress.findUnique({
    where: { userId_topicId: { userId, topicId } },
  });

  const completedAt =
    status === "COMPLETED"
      ? (existing?.completedAt ?? now)
      : null;

  const updated = await prisma.learningProgress.upsert({
    where: { userId_topicId: { userId, topicId } },
    create: {
      userId,
      topicId,
      status,
      lastStudiedAt: now,
      completedAt,
    },
    update: {
      status,
      lastStudiedAt: now,
      completedAt,
    },
  });

  return {
    topicId: updated.topicId,
    status: updated.status,
    lastStudiedAt: updated.lastStudiedAt?.toISOString() ?? null,
    completedAt: updated.completedAt?.toISOString() ?? null,
  };
}
