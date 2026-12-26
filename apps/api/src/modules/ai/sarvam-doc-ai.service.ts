import { unzipSync, strFromU8 } from "fflate";
import { logger } from "../../config/logger.js";
import {
  SarvamApiError,
  buildSarvamUrl,
  getSarvamHeaders,
  requireSarvamApiKey,
  sarvamFetchWithTimeout,
  sleepMs,
} from "./sarvam.client.js";

export interface ExtractedDocumentPage {
  pageNumber: number;
  contentMarkdown: string;
  hasTables: boolean;
  hasDiagrams: boolean;
  extractionQuality: number;
}

export interface SarvamParseResult {
  externalJobId: string;
  status: "completed" | "partially_completed";
  pages: ExtractedDocumentPage[];
}

export interface SarvamParseOptions {
  buffer: Buffer;
  filename: string;
  language?: string;
  digitalText?: boolean;
  idempotencyKey?: string;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  onJobCreated?: (jobId: string) => Promise<void>;
}

const TERMINAL_SUCCESS = new Set(["completed", "partially_completed"]);
const TERMINAL_FAILURE = new Set(["failed", "rejected", "error"]);

function estimateExtractionQuality(markdown: string): number {
  const trimmed = markdown.trim();
  if (trimmed.length === 0) return 0;
  if (trimmed.length < 40) return 0.35;
  const weirdChars = (trimmed.match(/[\uFFFD]/g) ?? []).length;
  const ratio = Math.max(0, 1 - weirdChars / Math.max(trimmed.length, 1));
  return Number(Math.min(1, Math.max(0.1, ratio)).toFixed(2));
}

function detectPageFeatures(markdown: string): {
  hasTables: boolean;
  hasDiagrams: boolean;
} {
  const hasTables = /<table|\n\|.+\|.+\|\n\|[\s:-]+\|/i.test(markdown);
  const hasDiagrams =
    /!\[[^\]]*\]\([^)]+\)|<figure|<svg|\bfig(ure)?\.?\s*\d+/i.test(markdown);
  return { hasTables, hasDiagrams };
}

/**
 * Splits a combined Markdown document into page-indexed entries using common
 * page delimiters or falls back to a single page entry.
 */
export function splitMarkdownIntoPages(markdown: string): ExtractedDocumentPage[] {
  const pageBreakRegex =
    /(?:^|\n)(?:---\s*page\s+(\d+)\s*---|<!--\s*page\s+(\d+)\s*-->|\f)/gi;
  const segments: { pageNumber: number; text: string }[] = [];

  let match: RegExpExecArray | null;
  let lastIndex = 0;
  let currentPage = 1;
  let sawMarker = false;

  while ((match = pageBreakRegex.exec(markdown)) !== null) {
    sawMarker = true;
    const chunk = markdown.slice(lastIndex, match.index).trim();
    if (chunk) {
      segments.push({ pageNumber: currentPage, text: chunk });
    }
    const explicitNum = Number(match[1] ?? match[2]);
    currentPage =
      Number.isInteger(explicitNum) && explicitNum > 0
        ? explicitNum
        : currentPage + 1;
    lastIndex = match.index + match[0].length;
  }

  const tail = markdown.slice(lastIndex).trim();
  if (tail) {
    segments.push({ pageNumber: sawMarker ? currentPage : 1, text: tail });
  }

  if (segments.length === 0) {
    segments.push({ pageNumber: 1, text: markdown.trim() });
  }

  return segments.map((seg) => {
    const { hasTables, hasDiagrams } = detectPageFeatures(seg.text);
    return {
      pageNumber: seg.pageNumber,
      contentMarkdown: seg.text,
      hasTables,
      hasDiagrams,
      extractionQuality: estimateExtractionQuality(seg.text),
    };
  });
}

/**
 * Extracts structured page content from Sarvam Document AI `/results` JSON.
 */
export function parseResultsJsonToPages(
  payload: unknown,
): ExtractedDocumentPage[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const root = payload as Record<string, unknown>;
  const docsCandidate = Array.isArray(root.documents)
    ? (root.documents as Array<Record<string, unknown>>)
    : null;
  const pagesFromDocs = docsCandidate
    ? docsCandidate.flatMap((doc) => (Array.isArray(doc.pages) ? doc.pages : []))
    : null;

  const pagesCandidate =
    (pagesFromDocs && pagesFromDocs.length > 0 ? pagesFromDocs : null) ??
    (Array.isArray(root.pages) ? root.pages : null) ??
    (Array.isArray((root.data as Record<string, unknown> | undefined)?.pages)
      ? ((root.data as Record<string, unknown>).pages as unknown[])
      : null) ??
    (Array.isArray((root.results as Record<string, unknown> | undefined)?.pages)
      ? ((root.results as Record<string, unknown>).pages as unknown[])
      : null);

  if (pagesCandidate && pagesCandidate.length > 0) {
    return pagesCandidate
      .map((item, idx) => {
        const rec = item as Record<string, unknown>;
        const pageNumber =
          typeof rec.page_num === "number"
            ? rec.page_num
            : typeof rec.page_number === "number"
              ? rec.page_number
              : typeof rec.page === "number"
                ? rec.page
                : idx + 1;

        let text = "";
        let blockHasTable = false;
        let blockHasDiagram = false;

        if (typeof rec.markdown === "string") text = rec.markdown;
        else if (typeof rec.content === "string") text = rec.content;
        else if (typeof rec.text === "string") text = rec.text;
        else if (typeof rec.html === "string") text = rec.html;
        else if (Array.isArray(rec.blocks)) {
          const orderedBlocks = [...(rec.blocks as Array<Record<string, unknown>>)].sort(
            (a, b) =>
              (typeof a.reading_order === "number" ? a.reading_order : 0) -
              (typeof b.reading_order === "number" ? b.reading_order : 0),
          );
          text = orderedBlocks
            .map((blk) => {
              const tag =
                typeof blk.layout_tag === "string"
                  ? blk.layout_tag.toLowerCase()
                  : "";
              if (tag.includes("table")) blockHasTable = true;
              if (tag.includes("figure") || tag.includes("image") || tag.includes("chart") || tag.includes("diagram")) {
                blockHasDiagram = true;
              }
              const raw =
                typeof blk.text === "string"
                  ? blk.text
                  : typeof blk.content === "string"
                    ? blk.content
                    : "";
              if (!raw.trim()) return "";
              if (tag.includes("title") || tag.includes("section_header") || tag.includes("heading")) {
                return `## ${raw.trim()}`;
              }
              return raw.trim();
            })
            .filter(Boolean)
            .join("\n\n");
        }

        const detected = detectPageFeatures(text);
        return {
          pageNumber,
          contentMarkdown: text.trim(),
          hasTables: blockHasTable || detected.hasTables,
          hasDiagrams: blockHasDiagram || detected.hasDiagrams,
          extractionQuality: estimateExtractionQuality(text),
        };
      })
      .sort((a, b) => a.pageNumber - b.pageNumber);
  }

  if (typeof root.markdown === "string" && root.markdown.trim()) {
    return splitMarkdownIntoPages(root.markdown);
  }
  if (typeof root.content === "string" && root.content.trim()) {
    return splitMarkdownIntoPages(root.content);
  }

  return [];
}

/**
 * Unpacks Sarvam Document AI's ZIP export (`metadata/page_NNN.json` + `.md`).
 */
export function parseDocAiZipToPages(zipBuffer: Buffer): ExtractedDocumentPage[] {
  const entries = unzipSync(new Uint8Array(zipBuffer));
  const keys = Object.keys(entries);

  // Prefer per-page metadata/page_NNN.json files if present
  const pageJsonKeys = keys
    .filter((k) => /page_?\d+\.json$/i.test(k))
    .sort((a, b) => a.localeCompare(b));

  if (pageJsonKeys.length > 0) {
    const pages: ExtractedDocumentPage[] = [];
    for (let i = 0; i < pageJsonKeys.length; i++) {
      const key = pageJsonKeys[i]!;
      const numMatch = key.match(/page_?(\d+)\.json$/i);
      const fallbackNum = numMatch ? Number(numMatch[1]) : i + 1;
      try {
        const parsed = JSON.parse(strFromU8(entries[key]!)) as Record<
          string,
          unknown
        >;
        const text =
          typeof parsed.markdown === "string"
            ? parsed.markdown
            : typeof parsed.content === "string"
              ? parsed.content
              : typeof parsed.text === "string"
                ? parsed.text
                : Array.isArray(parsed.blocks)
                  ? parsed.blocks
                      .map((b) =>
                        String(
                          (b as Record<string, unknown>).text ??
                            (b as Record<string, unknown>).content ??
                            "",
                        ),
                      )
                      .filter(Boolean)
                      .join("\n\n")
                  : "";
        const { hasTables, hasDiagrams } = detectPageFeatures(text);
        pages.push({
          pageNumber:
            typeof parsed.page_number === "number"
              ? parsed.page_number
              : fallbackNum,
          contentMarkdown: text.trim(),
          hasTables,
          hasDiagrams,
          extractionQuality: estimateExtractionQuality(text),
        });
      } catch {
        // Ignore malformed single page metadata file
      }
    }
    if (pages.some((p) => p.contentMarkdown.length > 0)) {
      return pages.sort((a, b) => a.pageNumber - b.pageNumber);
    }
  }

  // Fallback to combined markdown file inside the ZIP
  const mdKey = keys.find((k) => k.toLowerCase().endsWith(".md"));
  if (mdKey) {
    return splitMarkdownIntoPages(strFromU8(entries[mdKey]!));
  }

  return [];
}

/**
 * Calls the verified Sarvam Document AI `/doc-ai/v1/job/parse` async workflow.
 */
export async function parsePdfWithSarvamDocAI(
  options: SarvamParseOptions,
): Promise<SarvamParseResult> {
  const apiKey = requireSarvamApiKey();
  const pollIntervalMs = options.pollIntervalMs ?? 4_000;
  const maxPollAttempts = options.maxPollAttempts ?? 90; // ~6 minutes max

  const form = new FormData();
  const blob = new Blob([new Uint8Array(options.buffer)], {
    type: "application/pdf",
  });
  form.append("file", blob, options.filename);
  form.append("output_format", "md");
  form.append("language", options.language ?? "en-IN");
  if (options.digitalText !== undefined) {
    form.append("digital_text", String(options.digitalText));
  }

  const startRes = await sarvamFetchWithTimeout(
    buildSarvamUrl("/doc-ai/v1/job/parse"),
    {
      method: "POST",
      headers: getSarvamHeaders(
        apiKey,
        options.idempotencyKey
          ? { "Idempotency-Key": options.idempotencyKey }
          : undefined,
      ),
      body: form,
    },
    120_000,
  );

  if (!startRes.ok) {
    const bodyText = await startRes.text().catch(() => "");
    throw new SarvamApiError(
      `Sarvam Document AI parse submission failed (${startRes.status}): ${bodyText.slice(0, 300)}`,
      {
        statusCode: startRes.status,
        code: "DOC_AI_SUBMIT_FAILED",
        retryable: startRes.status === 429 || startRes.status >= 500,
      },
    );
  }

  const startPayload = (await startRes.json()) as { job_id?: string };
  const jobId = startPayload.job_id;
  if (!jobId) {
    throw new SarvamApiError(
      "Sarvam Document AI did not return a job_id.",
      { code: "DOC_AI_MISSING_JOB_ID" },
    );
  }

  if (options.onJobCreated) {
    await options.onJobCreated(jobId);
  }

  // Safe polling loop respecting Sarvam token-bucket rate limits
  let finalStatus: "completed" | "partially_completed" | null = null;
  for (let attempt = 1; attempt <= maxPollAttempts; attempt++) {
    await sleepMs(pollIntervalMs);

    const statusRes = await sarvamFetchWithTimeout(
      buildSarvamUrl(`/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`),
      {
        method: "GET",
        headers: getSarvamHeaders(apiKey),
      },
      30_000,
    );

    if (statusRes.status === 429) {
      logger.warn({ jobId, attempt }, "Sarvam status poll rate-limited; backing off");
      await sleepMs(pollIntervalMs * 2);
      continue;
    }

    if (!statusRes.ok) {
      throw new SarvamApiError(
        `Sarvam Document AI status check failed (${statusRes.status})`,
        {
          statusCode: statusRes.status,
          code: "DOC_AI_STATUS_FAILED",
          retryable: statusRes.status >= 500,
        },
      );
    }

    const statusJson = (await statusRes.json()) as {
      status?: string;
      error?: string;
      message?: string;
    };
    const state = (statusJson.status ?? "").toLowerCase();

    if (TERMINAL_SUCCESS.has(state)) {
      finalStatus = state as "completed" | "partially_completed";
      break;
    }

    if (TERMINAL_FAILURE.has(state)) {
      throw new SarvamApiError(
        `Sarvam Document AI job ${state}: ${statusJson.error ?? statusJson.message ?? "Unknown failure"}`,
        { code: `DOC_AI_${state.toUpperCase()}`, retryable: false },
      );
    }
  }

  if (!finalStatus) {
    throw new SarvamApiError(
      `Sarvam Document AI job ${jobId} timed out waiting for completion.`,
      { code: "DOC_AI_POLL_TIMEOUT", retryable: true },
    );
  }

  // Primary retrieval: direct JSON results
  let pages: ExtractedDocumentPage[] = [];
  const resultsRes = await sarvamFetchWithTimeout(
    buildSarvamUrl(`/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`),
    {
      method: "GET",
      headers: getSarvamHeaders(apiKey),
    },
    60_000,
  );

  if (resultsRes.ok) {
    const resultsJson = await resultsRes.json();
    pages = parseResultsJsonToPages(resultsJson);
  }

  // Fallback retrieval: signed download-url ZIP package
  if (pages.length === 0) {
    const dlMetaRes = await sarvamFetchWithTimeout(
      buildSarvamUrl(`/doc-ai/v1/job/${encodeURIComponent(jobId)}/download-url`),
      {
        method: "GET",
        headers: getSarvamHeaders(apiKey),
      },
      30_000,
    );

    if (!dlMetaRes.ok) {
      throw new SarvamApiError(
        `Failed to fetch Sarvam Document AI results (${resultsRes.status}) and download URL (${dlMetaRes.status}).`,
        { code: "DOC_AI_RESULTS_FAILED", retryable: true },
      );
    }

    const dlMeta = (await dlMetaRes.json()) as {
      download_url?: string;
      url?: string;
    };
    const zipUrl = dlMeta.download_url ?? dlMeta.url;
    if (!zipUrl) {
      throw new SarvamApiError(
        "Sarvam Document AI download-url endpoint did not return a URL.",
        { code: "DOC_AI_MISSING_DOWNLOAD_URL" },
      );
    }

    const zipRes = await sarvamFetchWithTimeout(zipUrl, { method: "GET" }, 120_000);
    if (!zipRes.ok) {
      throw new SarvamApiError(
        `Failed to download Sarvam Document AI output ZIP (${zipRes.status}).`,
        { code: "DOC_AI_ZIP_DOWNLOAD_FAILED", retryable: true },
      );
    }

    const zipBuffer = Buffer.from(await zipRes.arrayBuffer());
    pages = parseDocAiZipToPages(zipBuffer);
  }

  if (pages.length === 0) {
    throw new SarvamApiError(
      "Sarvam Document AI completed, but no readable text pages were extracted from the PDF.",
      { code: "DOC_AI_EMPTY_OUTPUT", retryable: false },
    );
  }

  return { externalJobId: jobId, status: finalStatus, pages };
}
