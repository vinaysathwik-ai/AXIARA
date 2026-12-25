import { z } from "zod";
import {
  OutlineStatusValues,
  ProcessingStatusValues,
  paginationQuerySchema,
  type OutlineStatus,
  type ProcessingStatus,
} from "./common.js";

export const SupportedDocLanguages = [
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
] as const;

export const docLanguageSchema = z.enum(SupportedDocLanguages).default("en-IN");
export type DocLanguage = z.infer<typeof docLanguageSchema>;

export const listDocumentsQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  status: z.enum(ProcessingStatusValues).optional(),
});
export type ListDocumentsQuery = z.infer<typeof listDocumentsQuerySchema>;

export const renameDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title cannot be empty.")
    .max(200, "Title must be 200 characters or fewer."),
});
export type RenameDocumentInput = z.infer<typeof renameDocumentSchema>;

export const startProcessingSchema = z.object({
  language: docLanguageSchema.optional(),
  digitalText: z.boolean().optional(),
  force: z.boolean().optional(),
});
export type StartProcessingInput = z.infer<typeof startProcessingSchema>;

// ---------------------------------------------------------------------------
// Outline Editing Contracts (Human-in-the-loop approval)
// ---------------------------------------------------------------------------

export const outlineTopicInputSchema = z.object({
  id: z.string().optional(),
  title: z
    .string()
    .trim()
    .min(1, "Topic title cannot be empty.")
    .max(240, "Topic title must be 240 characters or fewer."),
  orderIndex: z.number().int().min(0),
  sourcePages: z.array(z.number().int().min(1)).default([]),
  isUserCreated: z.boolean().optional(),
});
export type OutlineTopicInput = z.infer<typeof outlineTopicInputSchema>;

export const outlineChapterInputSchema = z.object({
  id: z.string().optional(),
  title: z
    .string()
    .trim()
    .min(1, "Chapter title cannot be empty.")
    .max(240, "Chapter title must be 240 characters or fewer."),
  summary: z.string().trim().max(1000).nullable().optional(),
  orderIndex: z.number().int().min(0),
  sourcePageStart: z.number().int().min(1).nullable().optional(),
  sourcePageEnd: z.number().int().min(1).nullable().optional(),
  topics: z.array(outlineTopicInputSchema).default([]),
});
export type OutlineChapterInput = z.infer<typeof outlineChapterInputSchema>;

export const updateOutlineSchema = z.object({
  chapters: z
    .array(outlineChapterInputSchema)
    .min(1, "Outline must contain at least one chapter."),
  approve: z.boolean().optional(),
});
export type UpdateOutlineInput = z.infer<typeof updateOutlineSchema>;

// ---------------------------------------------------------------------------
// AI Extraction Contract (validated against Sarvam 105B output)
// ---------------------------------------------------------------------------

export const aiOutlineTopicSchema = z.object({
  title: z.string().trim().min(1).max(240),
  source_pages: z.array(z.number().int().min(1)).default([]),
});

export const aiOutlineChapterSchema = z.object({
  title: z.string().trim().min(1).max(240),
  summary: z.string().trim().max(1000).optional().default(""),
  source_page_start: z.number().int().min(1).optional(),
  source_page_end: z.number().int().min(1).optional(),
  topics: z.array(aiOutlineTopicSchema).min(1),
});

export const aiOutlineExtractionSchema = z.object({
  document_title: z.string().trim().min(1).max(240).optional(),
  chapters: z.array(aiOutlineChapterSchema).min(1),
});
export type AIOutlineExtraction = z.infer<typeof aiOutlineExtractionSchema>;

// ---------------------------------------------------------------------------
// Response DTOs
// ---------------------------------------------------------------------------

export interface DocumentListItemDTO {
  id: string;
  title: string;
  originalFilename: string;
  fileSizeBytes: number;
  pageCount: number | null;
  processingStatus: ProcessingStatus;
  outlineStatus: OutlineStatus;
  chaptersCount: number;
  topicsCount: number;
  topicsCompletedCount: number;
  progressPercent: number;
  lastAccessedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetailDTO extends DocumentListItemDTO {
  mimeType: string;
  lastTopicId: string | null;
  signedPdfUrl: string | null;
  signedUrlExpiresInSeconds: number | null;
  lowQualityPages: number[];
  latestJob: ProcessingJobDTO | null;
}

export interface ProcessingJobDTO {
  id: string;
  documentId: string;
  queueJobId: string | null;
  externalJobId: string | null;
  stage: string;
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED";
  attemptCount: number;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProcessingStatusDTO {
  documentId: string;
  processingStatus: ProcessingStatus;
  outlineStatus: OutlineStatus;
  pageCount: number | null;
  lowQualityPages: number[];
  latestJob: ProcessingJobDTO | null;
}

export interface OutlineTopicDTO {
  id: string;
  chapterId: string;
  title: string;
  orderIndex: number;
  sourcePages: number[];
  isUserCreated: boolean;
}

export interface OutlineChapterDTO {
  id: string;
  title: string;
  summary: string | null;
  orderIndex: number;
  sourcePageStart: number | null;
  sourcePageEnd: number | null;
  isApproved: boolean;
  topics: OutlineTopicDTO[];
}

export interface DocumentOutlineDTO {
  documentId: string;
  documentTitle: string;
  pageCount: number | null;
  outlineStatus: OutlineStatus;
  processingStatus: ProcessingStatus;
  chapters: OutlineChapterDTO[];
}

export const outlineStatusSchema = z.enum(OutlineStatusValues);
