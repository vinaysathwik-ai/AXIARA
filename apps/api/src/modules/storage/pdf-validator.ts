import crypto from "node:crypto";
import { BadRequestError } from "../../lib/errors.js";
import { env } from "../../config/env.js";

const PDF_MAGIC_BYTES = Buffer.from("%PDF-");

export interface ValidatedPdfMetadata {
  originalFilename: string;
  sanitizedFilename: string;
  titleSuggestion: string;
  fileSizeBytes: number;
  sha256: string;
  mimeType: "application/pdf";
}

export function sanitizeFilename(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "document.pdf";
  const cleaned = base
    .replace(/[^\w.\- ]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  if (!cleaned.toLowerCase().endsWith(".pdf")) {
    return `${cleaned || "document"}.pdf`;
  }
  return cleaned;
}

export function deriveTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.pdf$/i, "");
  const normalized = withoutExt.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return (normalized || "Untitled Document").slice(0, 200);
}

export function validatePdfBuffer(
  buffer: Buffer,
  originalFilename: string,
  mimeType: string,
): ValidatedPdfMetadata {
  const maxBytes = env.MAX_PDF_UPLOAD_MB * 1024 * 1024;

  if (!buffer || buffer.length === 0) {
    throw new BadRequestError("Uploaded PDF file is empty.");
  }

  if (buffer.length > maxBytes) {
    throw new BadRequestError(
      `PDF exceeds the maximum allowed size of ${env.MAX_PDF_UPLOAD_MB} MB.`,
    );
  }

  const normalizedMime = mimeType.toLowerCase();
  if (
    normalizedMime !== "application/pdf" &&
    normalizedMime !== "application/octet-stream"
  ) {
    throw new BadRequestError("Only PDF files (application/pdf) are allowed.");
  }

  // Verify actual PDF magic header (%PDF- within first 1024 bytes per PDF spec)
  const headerSlice = buffer.subarray(0, Math.min(buffer.length, 1024));
  if (headerSlice.indexOf(PDF_MAGIC_BYTES) === -1) {
    throw new BadRequestError(
      "File integrity check failed: content is not a valid PDF document.",
    );
  }

  const sanitizedFilename = sanitizeFilename(originalFilename);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  return {
    originalFilename,
    sanitizedFilename,
    titleSuggestion: deriveTitleFromFilename(sanitizedFilename),
    fileSizeBytes: buffer.length,
    sha256,
    mimeType: "application/pdf",
  };
}

export function buildDocumentStorageKey(
  userId: string,
  documentId: string,
): string {
  return `users/${userId}/docs/${documentId}/source.pdf`;
}
