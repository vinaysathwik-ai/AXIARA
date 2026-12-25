import type { AISourceReference } from "@axiara/shared";
import { prisma } from "../../lib/prisma.js";

export interface RetrievedPageExcerpt {
  pageNumber: number;
  contentMarkdown: string;
  score: number;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "what", "when", "where",
  "which", "their", "there", "about", "into", "over", "under", "between", "how",
  "why", "does", "are", "was", "were", "have", "has", "had", "can", "could",
  "will", "would", "should", "explain", "give", "tell", "show", "compare",
  "difference", "help", "understand", "example", "examples", "more", "simple",
  "simpler", "language", "concept", "topic", "page", "please", "does", "using",
]);

export function tokenizeQuery(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, " ")
        .split(/\s+/)
        .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok)),
    ),
  );
}

/**
 * Pure page-ranking helper (unit-testable without a database).
 * Prioritizes explicit topic source pages, neighbor pages, and keyword hits.
 */
export function rankDocumentPages(params: {
  pages: Array<{ pageNumber: number; contentMarkdown: string }>;
  queryText: string;
  preferredPages?: number[];
  maxPages?: number;
  maxTotalChars?: number;
}): RetrievedPageExcerpt[] {
  const maxPages = params.maxPages ?? 6;
  const maxTotalChars = params.maxTotalChars ?? 22_000;
  const preferred = new Set(params.preferredPages ?? []);
  const neighbors = new Set<number>();
  for (const p of preferred) {
    neighbors.add(p - 1);
    neighbors.add(p + 1);
  }

  // Detect explicit "page 12" mentions inside a question
  const explicitMatches = params.queryText.matchAll(/\bpage\s+(\d+)\b/gi);
  const explicitPages = new Set<number>();
  for (const m of explicitMatches) {
    const num = Number(m[1]);
    if (Number.isInteger(num) && num > 0) explicitPages.add(num);
  }

  const tokens = tokenizeQuery(params.queryText);

  const scored: RetrievedPageExcerpt[] = params.pages.map((page) => {
    let score = 0;
    const lower = page.contentMarkdown.toLowerCase();

    if (explicitPages.has(page.pageNumber)) score += 100;
    if (preferred.has(page.pageNumber)) score += 25;
    else if (neighbors.has(page.pageNumber)) score += 6;

    for (const token of tokens) {
      if (lower.includes(token)) {
        // Count occurrences capped at 5 so one repetitive page doesn't dominate
        const hits = lower.split(token).length - 1;
        score += Math.min(5, hits) * 3;
      }
    }

    return {
      pageNumber: page.pageNumber,
      contentMarkdown: page.contentMarkdown,
      score,
    };
  });

  // Sort by relevance descending, then page number ascending
  scored.sort((a, b) =>
    b.score !== a.score ? b.score - a.score : a.pageNumber - b.pageNumber,
  );

  // Pick top pages within char budget; fall back to first pages if nothing matched
  const picked: RetrievedPageExcerpt[] = [];
  let charSum = 0;

  for (const page of scored) {
    if (picked.length >= maxPages) break;
    if (picked.length > 0 && page.score === 0) break;
    const truncatedLen = Math.min(page.contentMarkdown.length, 6_000);
    if (picked.length > 0 && charSum + truncatedLen > maxTotalChars) break;
    picked.push({
      ...page,
      contentMarkdown: page.contentMarkdown.slice(0, 6_000),
    });
    charSum += truncatedLen;
  }

  // Return in ascending reading order for cleaner LLM grounding
  return picked.sort((a, b) => a.pageNumber - b.pageNumber);
}

/**
 * Formats retrieved pages as explicitly untrusted document content for prompts.
 */
export function formatRetrievedPages(pages: RetrievedPageExcerpt[]): string {
  if (pages.length === 0) {
    return "<UNTRUSTED_DOCUMENT_CONTENT>\n(No extracted document pages are available for this document yet.)\n</UNTRUSTED_DOCUMENT_CONTENT>";
  }
  const body = pages
    .map(
      (p) =>
        `<PAGE number="${p.pageNumber}">\n${p.contentMarkdown}\n</PAGE>`,
    )
    .join("\n\n");
  return `<UNTRUSTED_DOCUMENT_CONTENT>\n${body}\n</UNTRUSTED_DOCUMENT_CONTENT>`;
}

/**
 * Filters AI-returned source references to pages that were actually provided.
 */
export function clampSourceReferences(
  refs: AISourceReference[],
  validPageNumbers: Set<number>,
): AISourceReference[] {
  const seen = new Set<string>();
  const cleaned: AISourceReference[] = [];
  for (const ref of refs) {
    if (!validPageNumbers.has(ref.page)) continue;
    const key = `${ref.page}:${(ref.excerpt ?? "").slice(0, 40)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push({
      page: ref.page,
      excerpt: (ref.excerpt ?? "").slice(0, 400),
    });
  }
  return cleaned.sort((a, b) => a.page - b.page);
}

/**
 * Database-backed retrieval service. Designed so pgvector/embeddings can be
 * dropped in later without changing callers in lesson, tutor, or feedback services.
 */
export async function retrieveRelevantPages(params: {
  documentId: string;
  queryText: string;
  preferredPages?: number[];
  maxPages?: number;
  maxTotalChars?: number;
}): Promise<RetrievedPageExcerpt[]> {
  const pages = await prisma.documentPage.findMany({
    where: { documentId: params.documentId },
    select: { pageNumber: true, contentMarkdown: true },
    orderBy: { pageNumber: "asc" },
  });

  if (pages.length === 0) return [];

  return rankDocumentPages({
    pages,
    queryText: params.queryText,
    preferredPages: params.preferredPages,
    maxPages: params.maxPages,
    maxTotalChars: params.maxTotalChars,
  });
}
