import type {
  CreateDiagramInput,
  CreateNoteInput,
  DiagramDTO,
  NoteDTO,
  UpdateDiagramInput,
  UpdateNoteInput,
} from "@axiara/shared";
import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { getOwnedTopicOrThrow } from "../learning-content/learning-content.service.js";

function toNoteDTO(n: {
  id: string;
  topicId: string;
  documentId: string;
  kind: NoteDTO["kind"];
  content: string;
  createdAt: Date;
  updatedAt: Date;
}): NoteDTO {
  return {
    id: n.id,
    topicId: n.topicId,
    documentId: n.documentId,
    kind: n.kind,
    content: n.content,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

function toDiagramDTO(d: {
  id: string;
  topicId: string;
  title: string;
  format: DiagramDTO["format"];
  authorType: DiagramDTO["authorType"];
  sourceData: string | null;
  createdAt: Date;
  updatedAt: Date;
}): DiagramDTO {
  return {
    id: d.id,
    topicId: d.topicId,
    title: d.title,
    format: d.format,
    authorType: d.authorType,
    sourceData: d.sourceData,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

export async function listTopicNotes(
  userId: string,
  topicId: string,
): Promise<NoteDTO[]> {
  await getOwnedTopicOrThrow(userId, topicId);
  const rows = await prisma.note.findMany({
    where: { userId, topicId },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map(toNoteDTO);
}

export async function createNote(
  userId: string,
  topicId: string,
  input: CreateNoteInput,
): Promise<NoteDTO> {
  const topic = await getOwnedTopicOrThrow(userId, topicId);
  const created = await prisma.note.create({
    data: {
      userId,
      documentId: topic.documentId,
      topicId: topic.id,
      kind: input.kind,
      content: input.content,
    },
  });
  return toNoteDTO(created);
}

export async function updateNote(
  userId: string,
  noteId: string,
  input: UpdateNoteInput,
): Promise<NoteDTO> {
  const existing = await prisma.note.findFirst({
    where: { id: noteId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Note not found.");
  }

  const updated = await prisma.note.update({
    where: { id: existing.id },
    data: {
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      content: input.content,
    },
  });
  return toNoteDTO(updated);
}

export async function deleteNote(
  userId: string,
  noteId: string,
): Promise<{ deleted: true }> {
  const existing = await prisma.note.findFirst({
    where: { id: noteId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Note not found.");
  }

  await prisma.note.delete({ where: { id: existing.id } });
  return { deleted: true };
}

export async function createDiagram(
  userId: string,
  topicId: string,
  input: CreateDiagramInput,
): Promise<DiagramDTO> {
  await getOwnedTopicOrThrow(userId, topicId);
  const created = await prisma.diagram.create({
    data: {
      userId,
      topicId,
      title: input.title,
      format: input.format,
      authorType: "USER",
      sourceData: input.sourceData,
    },
  });
  return toDiagramDTO(created);
}

export async function updateDiagram(
  userId: string,
  diagramId: string,
  input: UpdateDiagramInput,
): Promise<DiagramDTO> {
  const existing = await prisma.diagram.findFirst({
    where: { id: diagramId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Diagram not found.");
  }

  const updated = await prisma.diagram.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.sourceData !== undefined
        ? { sourceData: input.sourceData }
        : {}),
    },
  });
  return toDiagramDTO(updated);
}

export async function deleteDiagram(
  userId: string,
  diagramId: string,
): Promise<{ deleted: true }> {
  const existing = await prisma.diagram.findFirst({
    where: { id: diagramId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Diagram not found.");
  }

  await prisma.diagram.delete({ where: { id: existing.id } });
  return { deleted: true };
}
