import type {
  CreateRevisionScheduleInput,
  ListSchedulesQuery,
  RevisionScheduleDTO,
  UpdateRevisionScheduleInput,
} from "@axiara/shared";
import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";

function parseScheduleDate(raw: string): Date {
  // Accept YYYY-MM-DD (set to 09:00 UTC) or full ISO datetime
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T09:00:00.000Z`);
  }
  return new Date(raw);
}

function toScheduleDTO(row: {
  id: string;
  documentId: string;
  document: { title: string };
  topicId: string | null;
  topic: { title: string } | null;
  revisionId: string | null;
  revision: { title: string } | null;
  scheduledFor: Date;
  status: RevisionScheduleDTO["status"];
  completedAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): RevisionScheduleDTO {
  return {
    id: row.id,
    documentId: row.documentId,
    documentTitle: row.document.title,
    topicId: row.topicId,
    topicTitle: row.topic?.title ?? null,
    revisionId: row.revisionId,
    revisionTitle: row.revision?.title ?? null,
    scheduledFor: row.scheduledFor.toISOString(),
    status: row.status,
    completedAt: row.completedAt?.toISOString() ?? null,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const scheduleInclude = {
  document: { select: { title: true } },
  topic: { select: { title: true } },
  revision: { select: { title: true } },
};

export async function listRevisionSchedules(
  userId: string,
  query: ListSchedulesQuery,
): Promise<RevisionScheduleDTO[]> {
  const rows = await prisma.revisionSchedule.findMany({
    where: {
      userId,
      document: { deletedAt: null },
      ...(query.status ? { status: query.status } : {}),
      ...(query.documentId ? { documentId: query.documentId } : {}),
    },
    include: scheduleInclude,
    orderBy: { scheduledFor: "asc" },
    take: 150,
  });
  return rows.map(toScheduleDTO);
}

export async function createRevisionSchedule(
  userId: string,
  input: CreateRevisionScheduleInput,
): Promise<RevisionScheduleDTO> {
  const doc = await prisma.document.findFirst({
    where: { id: input.documentId, userId, deletedAt: null },
    select: { id: true },
  });
  if (!doc) {
    throw new NotFoundError("Document not found.");
  }

  if (input.topicId) {
    const topic = await prisma.topic.findFirst({
      where: { id: input.topicId, documentId: doc.id },
      select: { id: true },
    });
    if (!topic) throw new NotFoundError("Topic not found in this document.");
  }

  if (input.revisionId) {
    const rev = await prisma.revision.findFirst({
      where: { id: input.revisionId, userId, documentId: doc.id },
      select: { id: true },
    });
    if (!rev) throw new NotFoundError("Revision not found in this document.");
  }

  const created = await prisma.revisionSchedule.create({
    data: {
      userId,
      documentId: doc.id,
      topicId: input.topicId ?? null,
      revisionId: input.revisionId ?? null,
      scheduledFor: parseScheduleDate(input.scheduledFor),
      status: "SCHEDULED",
      notes: input.notes ?? null,
    },
    include: scheduleInclude,
  });

  return toScheduleDTO(created);
}

export async function updateRevisionSchedule(
  userId: string,
  scheduleId: string,
  input: UpdateRevisionScheduleInput,
): Promise<RevisionScheduleDTO> {
  const existing = await prisma.revisionSchedule.findFirst({
    where: { id: scheduleId, userId },
  });
  if (!existing) {
    throw new NotFoundError("Revision schedule not found.");
  }

  const nextCompletedAt =
    input.status === undefined
      ? existing.completedAt
      : input.status === "COMPLETED"
        ? (existing.completedAt ?? new Date())
        : null;

  const updated = await prisma.revisionSchedule.update({
    where: { id: existing.id },
    data: {
      ...(input.scheduledFor !== undefined
        ? { scheduledFor: parseScheduleDate(input.scheduledFor) }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      completedAt: nextCompletedAt,
    },
    include: scheduleInclude,
  });

  return toScheduleDTO(updated);
}

export async function deleteRevisionSchedule(
  userId: string,
  scheduleId: string,
): Promise<{ deleted: true }> {
  const existing = await prisma.revisionSchedule.findFirst({
    where: { id: scheduleId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Revision schedule not found.");
  }

  await prisma.revisionSchedule.delete({ where: { id: existing.id } });
  return { deleted: true };
}
