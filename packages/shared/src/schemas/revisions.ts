import { z } from "zod";
import {
  RevisionModeValues,
  RevisionScheduleStatusValues,
  type RevisionMode,
  type RevisionScheduleStatus,
} from "./common.js";
import {
  aiComplexityOrFormulaSchema,
  aiLessonExampleSchema,
  aiSourceReferenceSchema,
  aiVisualizationSchema,
} from "./learning.js";

export const RevisionScopeValues = ["DOCUMENT", "CHAPTER", "TOPIC"] as const;
export const revisionScopeSchema = z.enum(RevisionScopeValues);
export type RevisionScope = z.infer<typeof revisionScopeSchema>;

export const RevisionStatusValues = ["GENERATING", "READY", "FAILED"] as const;
export const revisionStatusSchema = z.enum(RevisionStatusValues);
export type RevisionStatus = z.infer<typeof revisionStatusSchema>;

// ---------------------------------------------------------------------------
// Structured AI Revision Content Contracts
// ---------------------------------------------------------------------------

export const revisionComparisonSchema = z.object({
  title: z.string().trim().min(1).max(200),
  items: z
    .array(
      z.object({
        concept: z.string().trim().min(1).max(160),
        summary: z.string().trim().min(1).max(600),
      }),
    )
    .min(1)
    .max(8),
});
export type RevisionComparison = z.infer<typeof revisionComparisonSchema>;

export const quickRevisionContentSchema = z.object({
  mode: z.literal("QUICK").default("QUICK"),
  title: z.string().trim().min(1).max(240),
  overview: z.string().trim().min(1).max(1500),
  definitions: z
    .array(
      z.object({
        term: z.string().trim().min(1).max(160),
        definition: z.string().trim().min(1).max(800),
      }),
    )
    .max(25)
    .default([]),
  key_points: z.array(z.string().trim().min(1).max(600)).max(30).default([]),
  formulas: z.array(aiComplexityOrFormulaSchema).max(15).default([]),
  key_examples: z.array(aiLessonExampleSchema).max(12).default([]),
  comparisons: z.array(revisionComparisonSchema).max(8).default([]),
  diagrams: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        code: z.string().trim().min(1).max(6000),
        caption: z.string().trim().max(400).optional().default(""),
      }),
    )
    .max(5)
    .default([]),
  user_notes_highlights: z
    .array(
      z.object({
        topic_title: z.string().trim().min(1).max(240),
        kind: z.string().trim().min(1).max(40),
        content: z.string().trim().min(1).max(3000),
      }),
    )
    .max(30)
    .default([]),
  source_references: z.array(aiSourceReferenceSchema).max(30).default([]),
});
export type QuickRevisionContent = z.infer<typeof quickRevisionContentSchema>;

export const detailedRevisionTopicSchema = z.object({
  topic_title: z.string().trim().min(1).max(240),
  definition: z.string().trim().max(2000).nullable().optional(),
  explanation: z.string().trim().min(1).max(6000),
  examples: z.array(aiLessonExampleSchema).max(6).default([]),
  key_points: z.array(z.string().trim().min(1).max(600)).max(15).default([]),
  formulas: z.array(aiComplexityOrFormulaSchema).max(10).default([]),
  visualization: aiVisualizationSchema,
  user_notes: z
    .array(
      z.object({
        kind: z.string().trim().min(1).max(40),
        content: z.string().trim().min(1).max(4000),
      }),
    )
    .max(12)
    .default([]),
  clarifications: z.string().trim().max(2000).nullable().optional(),
  source_references: z.array(aiSourceReferenceSchema).max(15).default([]),
});
export type DetailedRevisionTopic = z.infer<typeof detailedRevisionTopicSchema>;

export const detailedRevisionContentSchema = z.object({
  mode: z.literal("DETAILED").default("DETAILED"),
  title: z.string().trim().min(1).max(240),
  overview: z.string().trim().min(1).max(2000),
  chapters: z
    .array(
      z.object({
        chapter_title: z.string().trim().min(1).max(240),
        summary: z.string().trim().max(1200).optional().default(""),
        topics: z.array(detailedRevisionTopicSchema).min(1),
      }),
    )
    .min(1),
  source_references: z.array(aiSourceReferenceSchema).max(40).default([]),
});
export type DetailedRevisionContent = z.infer<
  typeof detailedRevisionContentSchema
>;

export type RevisionContentPayload =
  | QuickRevisionContent
  | DetailedRevisionContent;

// ---------------------------------------------------------------------------
// API Request Schemas
// ---------------------------------------------------------------------------

export const createRevisionSchema = z.object({
  documentId: z.string().min(1),
  scope: revisionScopeSchema.default("DOCUMENT"),
  scopeId: z.string().min(1).optional(),
  mode: z.enum(RevisionModeValues).default("QUICK"),
  async: z.boolean().optional().default(true),
});
export type CreateRevisionInput = z.infer<typeof createRevisionSchema>;

export const listRevisionsQuerySchema = z.object({
  documentId: z.string().min(1).optional(),
  scope: revisionScopeSchema.optional(),
  mode: z.enum(RevisionModeValues).optional(),
});
export type ListRevisionsQuery = z.infer<typeof listRevisionsQuerySchema>;

export const createRevisionScheduleSchema = z.object({
  documentId: z.string().min(1),
  topicId: z.string().min(1).optional().nullable(),
  revisionId: z.string().min(1).optional().nullable(),
  scheduledFor: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type CreateRevisionScheduleInput = z.infer<
  typeof createRevisionScheduleSchema
>;

export const updateRevisionScheduleSchema = z
  .object({
    scheduledFor: z
      .string()
      .datetime({ offset: true })
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .optional(),
    status: z.enum(RevisionScheduleStatusValues).optional(),
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .refine(
    (data) =>
      data.scheduledFor !== undefined ||
      data.status !== undefined ||
      data.notes !== undefined,
    { message: "Provide at least one field to update." },
  );
export type UpdateRevisionScheduleInput = z.infer<
  typeof updateRevisionScheduleSchema
>;

export const listSchedulesQuerySchema = z.object({
  status: z.enum(RevisionScheduleStatusValues).optional(),
  documentId: z.string().min(1).optional(),
});
export type ListSchedulesQuery = z.infer<typeof listSchedulesQuerySchema>;

export const ttsRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Text is required.")
    .max(2500, "Text exceeds Bulbul REST limit of 2,500 characters."),
  languageCode: z
    .enum([
      "en-IN",
      "hi-IN",
      "bn-IN",
      "gu-IN",
      "kn-IN",
      "ml-IN",
      "mr-IN",
      "od-IN",
      "pa-IN",
      "ta-IN",
      "te-IN",
    ])
    .default("en-IN"),
  speaker: z.string().trim().max(80).optional(),
});
export type TTSRequestInput = z.infer<typeof ttsRequestSchema>;

// ---------------------------------------------------------------------------
// Response DTOs
// ---------------------------------------------------------------------------

export interface RevisionListItemDTO {
  id: string;
  documentId: string;
  documentTitle: string;
  scope: RevisionScope;
  scopeId: string;
  mode: RevisionMode;
  version: number;
  title: string;
  status: RevisionStatus;
  hasExportPdf: boolean;
  includedNotesCount: number;
  topicsCount: number;
  model: string | null;
  promptVersion: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RevisionVersionSummaryDTO {
  id: string;
  version: number;
  status: RevisionStatus;
  hasExportPdf: boolean;
  createdAt: string;
}

export interface RevisionDetailDTO extends RevisionListItemDTO {
  content: RevisionContentPayload | null;
  signedExportUrl: string | null;
  signedUrlExpiresInSeconds: number | null;
  versions: RevisionVersionSummaryDTO[];
}

export interface RevisionExportDTO {
  revisionId: string;
  storageKey: string;
  signedPdfUrl: string;
  expiresInSeconds: number;
  fileSizeBytes: number;
}

export interface RevisionScheduleDTO {
  id: string;
  documentId: string;
  documentTitle: string;
  topicId: string | null;
  topicTitle: string | null;
  revisionId: string | null;
  revisionTitle: string | null;
  scheduledFor: string;
  status: RevisionScheduleStatus;
  completedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TTSResponseDTO {
  audioBase64: string;
  mimeType: string;
  model: string;
  speaker: string;
  languageCode: string;
  requestId?: string;
}
