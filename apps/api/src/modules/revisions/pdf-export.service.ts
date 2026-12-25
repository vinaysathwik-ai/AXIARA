import { chromium } from "playwright";
import type {
  DetailedRevisionContent,
  QuickRevisionContent,
  RevisionContentPayload,
} from "@axiara/shared";

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderQuickBody(content: QuickRevisionContent): string {
  const parts: string[] = [];

  if (content.definitions.length > 0) {
    parts.push(`<section>
      <h2>Key Definitions</h2>
      <div class="grid">
        ${content.definitions
          .map(
            (d) =>
              `<div class="card"><strong>${escapeHtml(d.term)}</strong><p>${escapeHtml(d.definition)}</p></div>`,
          )
          .join("")}
      </div>
    </section>`);
  }

  if (content.key_points.length > 0) {
    parts.push(`<section>
      <h2>Important Points</h2>
      <ul>${content.key_points.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
    </section>`);
  }

  if (content.formulas.length > 0) {
    parts.push(`<section>
      <h2>Formulas &amp; Technical Details</h2>
      ${content.formulas
        .map(
          (f) =>
            `<div class="card"><strong>${escapeHtml(f.label)}</strong><div class="code">${escapeHtml(f.value)}</div>${f.explanation ? `<p class="muted">${escapeHtml(f.explanation)}</p>` : ""}</div>`,
        )
        .join("")}
    </section>`);
  }

  if (content.key_examples.length > 0) {
    parts.push(`<section>
      <h2>Key Examples</h2>
      ${content.key_examples
        .map(
          (ex) =>
            `<div class="card"><strong>${escapeHtml(ex.title)}</strong><p>${escapeHtml(ex.explanation)}</p></div>`,
        )
        .join("")}
    </section>`);
  }

  if (content.comparisons.length > 0) {
    parts.push(`<section>
      <h2>Essential Comparisons</h2>
      ${content.comparisons
        .map(
          (cmp) => `<h3>${escapeHtml(cmp.title)}</h3>
          <table><thead><tr><th>Concept</th><th>Summary</th></tr></thead>
          <tbody>${cmp.items
            .map(
              (item) =>
                `<tr><td>${escapeHtml(item.concept)}</td><td>${escapeHtml(item.summary)}</td></tr>`,
            )
            .join("")}</tbody></table>`,
        )
        .join("")}
    </section>`);
  }

  if (content.diagrams.length > 0) {
    parts.push(`<section>
      <h2>Diagram Blueprints</h2>
      ${content.diagrams
        .map(
          (d) =>
            `<div class="card"><strong>${escapeHtml(d.title)}</strong><pre class="code">${escapeHtml(d.code)}</pre>${d.caption ? `<p class="muted">${escapeHtml(d.caption)}</p>` : ""}</div>`,
        )
        .join("")}
    </section>`);
  }

  if (content.user_notes_highlights.length > 0) {
    parts.push(`<section>
      <h2>My Personal Notes &amp; Highlights</h2>
      ${content.user_notes_highlights
        .map(
          (n) =>
            `<div class="note-card"><div class="note-meta">${escapeHtml(n.topic_title)} · ${escapeHtml(n.kind)}</div><p>${escapeHtml(n.content)}</p></div>`,
        )
        .join("")}
    </section>`);
  }

  return parts.join("\n");
}

function renderDetailedBody(content: DetailedRevisionContent): string {
  return content.chapters
    .map(
      (ch, ci) => `<section class="chapter">
        <h2>Chapter ${ci + 1}: ${escapeHtml(ch.chapter_title)}</h2>
        ${ch.summary ? `<p class="muted">${escapeHtml(ch.summary)}</p>` : ""}
        ${ch.topics
          .map(
            (t) => `<article class="topic">
              <h3>${escapeHtml(t.topic_title)}</h3>
              ${t.definition ? `<div class="card"><strong>Definition</strong><p>${escapeHtml(t.definition)}</p></div>` : ""}
              <p>${escapeHtml(t.explanation)}</p>
              ${
                t.examples.length > 0
                  ? `<h4>Examples</h4>${t.examples
                      .map(
                        (ex) =>
                          `<div class="card"><strong>${escapeHtml(ex.title)}</strong><p>${escapeHtml(ex.explanation)}</p></div>`,
                      )
                      .join("")}`
                  : ""
              }
              ${
                t.key_points.length > 0
                  ? `<h4>Important Points</h4><ul>${t.key_points.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>`
                  : ""
              }
              ${
                t.formulas.length > 0
                  ? `<h4>Formulas</h4>${t.formulas
                      .map(
                        (f) =>
                          `<div class="card"><strong>${escapeHtml(f.label)}</strong><div class="code">${escapeHtml(f.value)}</div>${f.explanation ? `<p class="muted">${escapeHtml(f.explanation)}</p>` : ""}</div>`,
                      )
                      .join("")}`
                  : ""
              }
              ${
                t.visualization?.code
                  ? `<h4>Diagram: ${escapeHtml(t.visualization.title)}</h4><pre class="code">${escapeHtml(t.visualization.code)}</pre>`
                  : ""
              }
              ${
                t.user_notes.length > 0
                  ? `<h4>My Notes</h4>${t.user_notes
                      .map(
                        (n) =>
                          `<div class="note-card"><div class="note-meta">${escapeHtml(n.kind)}</div><p>${escapeHtml(n.content)}</p></div>`,
                      )
                      .join("")}`
                  : ""
              }
              ${
                t.clarifications
                  ? `<div class="card"><strong>Additional Clarification</strong><p>${escapeHtml(t.clarifications)}</p></div>`
                  : ""
              }
              ${
                t.source_references.length > 0
                  ? `<div class="refs">Sources: ${t.source_references.map((r) => `p. ${r.page}`).join(", ")}</div>`
                  : ""
              }
            </article>`,
          )
          .join("\n")}
      </section>`,
    )
    .join("\n");
}

/**
 * Generates a static, XSS-safe, print-ready HTML document for headless Chromium.
 */
export function buildRevisionPrintHtml(params: {
  documentTitle: string;
  revisionTitle: string;
  mode: "QUICK" | "DETAILED";
  version: number;
  createdAt: Date;
  content: RevisionContentPayload;
}): string {
  const dateStr = params.createdAt.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const body =
    params.content.mode === "QUICK"
      ? renderQuickBody(params.content)
      : renderDetailedBody(params.content);

  const refs =
    params.content.source_references.length > 0
      ? `<section class="refs-section"><h2>Source References</h2><p class="muted">Pages cited: ${Array.from(new Set(params.content.source_references.map((r) => r.page))).sort((a, b) => a - b).join(", ")}</p></section>`
      : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(params.revisionTitle)}</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #1a1917;
    line-height: 1.55;
    font-size: 11pt;
    margin: 0;
    padding: 0;
  }
  .cover {
    border-bottom: 1.5px solid #1a1917;
    padding-bottom: 18px;
    margin-bottom: 24px;
  }
  .brand {
    font-size: 9pt;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #6b655c;
    margin-bottom: 8px;
  }
  h1 { font-size: 22pt; margin: 0 0 6px 0; line-height: 1.2; }
  .meta { font-size: 9.5pt; color: #57534c; }
  .overview { margin-top: 12px; color: #3a3733; font-size: 10.5pt; }
  h2 {
    font-size: 14pt;
    border-bottom: 1px solid #ddd7ce;
    padding-bottom: 4px;
    margin: 24px 0 12px 0;
    page-break-after: avoid;
  }
  h3 { font-size: 12pt; margin: 16px 0 6px 0; page-break-after: avoid; }
  h4 { font-size: 10pt; text-transform: uppercase; letter-spacing: 0.05em; color: #57534c; margin: 12px 0 6px 0; page-break-after: avoid; }
  p { margin: 0 0 8px 0; white-space: pre-wrap; }
  ul { margin: 0 0 10px 0; padding-left: 18px; }
  li { margin-bottom: 4px; }
  .card {
    border: 1px solid #e2ddd4;
    background: #faf9f7;
    border-radius: 6px;
    padding: 10px 12px;
    margin-bottom: 10px;
    page-break-inside: avoid;
  }
  .note-card {
    border-left: 3px solid #1a1917;
    background: #f4f2ee;
    padding: 9px 12px;
    margin-bottom: 10px;
    page-break-inside: avoid;
  }
  .note-meta {
    font-size: 8.5pt;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #57534c;
    margin-bottom: 4px;
  }
  .code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 9pt;
    background: #f0ede7;
    padding: 6px 8px;
    border-radius: 4px;
    margin: 6px 0;
    white-space: pre-wrap;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 14px 0;
    page-break-inside: avoid;
  }
  th, td {
    border: 1px solid #ddd7ce;
    padding: 7px 10px;
    text-align: left;
    font-size: 9.5pt;
    vertical-align: top;
  }
  th { background: #f3f1ed; font-weight: 600; }
  .muted { color: #6b655c; font-size: 9.5pt; }
  .refs { font-size: 8.5pt; color: #6b655c; margin-top: 8px; }
  .topic { margin-bottom: 18px; }
</style>
</head>
<body>
  <header class="cover">
    <div class="brand">AXIARA Study Revision</div>
    <h1>${escapeHtml(params.revisionTitle)}</h1>
    <div class="meta">${escapeHtml(params.documentTitle)} · ${escapeHtml(params.mode)} Revision · Version ${params.version} · ${escapeHtml(dateStr)}</div>
    <p class="overview">${escapeHtml(params.content.overview)}</p>
  </header>
  ${body}
  ${refs}
</body>
</html>`;
}

/**
 * Renders an HTML print document into a paginated PDF using headless Chromium
 * (Playwright). JavaScript execution and external network requests are disabled
 * for security.
 */
export async function renderHtmlToPdfBuffer(html: string): Promise<Buffer> {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    // Block all outbound network requests inside the PDF renderer
    await page.route("**/*", (route) => route.abort());
    await page.setContent(html, { waitUntil: "domcontentloaded" });

    const pdfBytes = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: `<div></div>`,
      footerTemplate: `<div style="width:100%;font-size:8px;color:#7a746b;text-align:center;font-family:sans-serif;">AXIARA Revision Packet · Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>`,
      margin: {
        top: "18mm",
        right: "16mm",
        bottom: "18mm",
        left: "16mm",
      },
    });

    return Buffer.from(pdfBytes);
  } finally {
    await browser.close();
  }
}

export function buildRevisionPdfStorageKey(
  userId: string,
  documentId: string,
  revisionId: string,
): string {
  return `users/${userId}/docs/${documentId}/revisions/${revisionId}.pdf`;
}
