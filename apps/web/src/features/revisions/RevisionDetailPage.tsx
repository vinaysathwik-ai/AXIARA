import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarPlus,
  Download,
  RefreshCw,
  Volume2,
} from "lucide-react";
import type {
  DetailedRevisionContent,
  QuickRevisionContent,
  RevisionDetailDTO,
  RevisionExportDTO,
  TTSResponseDTO,
} from "@axiara/shared";
import { apiFetch, ApiClientError } from "../../lib/api";
import { MermaidDiagram } from "../workspace/MermaidDiagram";

function QuickRevisionView({ content }: { content: QuickRevisionContent }) {
  return (
    <div className="space-y-6">
      <p
        className="text-[14.5px] leading-relaxed"
        style={{ color: "var(--text-secondary)" }}
      >
        {content.overview}
      </p>

      {content.definitions.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Key Definitions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {content.definitions.map((d, i) => (
              <div key={i} className="surface-subtle rounded-lg p-3.5 space-y-1">
                <div className="text-[13.5px] font-semibold">{d.term}</div>
                <p className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                  {d.definition}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {content.key_points.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Important Points
          </h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[14px]">
            {content.key_points.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
        </section>
      )}

      {content.formulas.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Formulas &amp; Technical Details
          </h2>
          <div className="space-y-2">
            {content.formulas.map((f, i) => (
              <div key={i} className="surface-subtle rounded-lg p-3.5 space-y-1">
                <div className="text-[13.5px] font-medium">{f.label}</div>
                <code className="block text-[13px]">{f.value}</code>
                {f.explanation && (
                  <p className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                    {f.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {content.key_examples.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Key Examples
          </h2>
          <div className="space-y-2.5">
            {content.key_examples.map((ex, i) => (
              <div key={i} className="rounded-lg border p-3.5 space-y-1">
                <div className="text-[13.5px] font-medium">{ex.title}</div>
                <p className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                  {ex.explanation}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {content.comparisons.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Essential Comparisons
          </h2>
          {content.comparisons.map((cmp, i) => (
            <div key={i} className="space-y-1.5">
              <h3 className="text-[14px] font-semibold">{cmp.title}</h3>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-[13px] text-left">
                  <thead style={{ backgroundColor: "var(--bg-subtle)" }}>
                    <tr>
                      <th className="px-3.5 py-2 font-medium border-b">Concept</th>
                      <th className="px-3.5 py-2 font-medium border-b">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {cmp.items.map((item, j) => (
                      <tr key={j}>
                        <td className="px-3.5 py-2 font-medium whitespace-nowrap">{item.concept}</td>
                        <td className="px-3.5 py-2" style={{ color: "var(--text-secondary)" }}>
                          {item.summary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </section>
      )}

      {content.diagrams.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Diagrams
          </h2>
          {content.diagrams.map((d, i) => (
            <MermaidDiagram key={i} code={d.code} title={d.title} caption={d.caption} />
          ))}
        </section>
      )}

      {content.user_notes_highlights.length > 0 && (
        <section className="space-y-2.5 pt-3 border-t">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            My Personal Notes &amp; Highlights
          </h2>
          <div className="space-y-2.5">
            {content.user_notes_highlights.map((n, i) => (
              <div
                key={i}
                className="rounded-lg border-l-2 p-3.5 space-y-1"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderLeftColor: "var(--accent)",
                }}
              >
                <div className="text-[11.5px] font-medium" style={{ color: "var(--text-muted)" }}>
                  {n.topic_title} · {n.kind}
                </div>
                <p className="text-[13.5px] whitespace-pre-wrap">{n.content}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function DetailedRevisionView({
  content,
}: {
  content: DetailedRevisionContent;
}) {
  return (
    <div className="space-y-8">
      <p
        className="text-[14.5px] leading-relaxed"
        style={{ color: "var(--text-secondary)" }}
      >
        {content.overview}
      </p>

      {content.chapters.map((ch, ci) => (
        <section key={ci} className="space-y-4">
          <div className="border-b pb-2">
            <h2 className="text-lg font-semibold tracking-tight">
              Chapter {ci + 1}: {ch.chapter_title}
            </h2>
            {ch.summary && (
              <p className="text-[13.5px] mt-1" style={{ color: "var(--text-secondary)" }}>
                {ch.summary}
              </p>
            )}
          </div>

          <div className="space-y-5">
            {ch.topics.map((t, ti) => (
              <article key={ti} className="surface-subtle rounded-xl p-5 space-y-3.5">
                <h3 className="text-[15.5px] font-semibold">{t.topic_title}</h3>
                {t.definition && (
                  <div className="rounded-md border p-3 text-[13.5px]" style={{ backgroundColor: "var(--bg-surface)" }}>
                    <div className="text-[11px] uppercase tracking-wider mb-0.5" style={{ color: "var(--text-muted)" }}>
                      Definition
                    </div>
                    {t.definition}
                  </div>
                )}
                <p className="text-[14px] leading-relaxed whitespace-pre-wrap">
                  {t.explanation}
                </p>
                {t.examples.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11.5px] font-medium uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                      Examples
                    </div>
                    {t.examples.map((ex, ei) => (
                      <div key={ei} className="text-[13px]">
                        <strong>{ex.title}:</strong> {ex.explanation}
                      </div>
                    ))}
                  </div>
                )}
                {t.key_points.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-[13.5px]">
                    {t.key_points.map((p, pi) => (
                      <li key={pi}>{p}</li>
                    ))}
                  </ul>
                )}
                {t.formulas.length > 0 && (
                  <div className="space-y-1.5">
                    {t.formulas.map((f, fi) => (
                      <div key={fi} className="rounded-md border p-2.5 text-[12.5px]" style={{ backgroundColor: "var(--bg-surface)" }}>
                        <strong>{f.label}:</strong> <code>{f.value}</code>
                      </div>
                    ))}
                  </div>
                )}
                {t.visualization?.code && (
                  <MermaidDiagram
                    code={t.visualization.code}
                    title={t.visualization.title}
                    caption={t.visualization.caption}
                  />
                )}
                {t.user_notes.length > 0 && (
                  <div className="space-y-2 pt-2 border-t">
                    <div className="text-[11.5px] font-medium uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                      My Notes
                    </div>
                    {t.user_notes.map((n, ni) => (
                      <div
                        key={ni}
                        className="rounded-md border-l-2 p-3 text-[13px]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderLeftColor: "var(--accent)",
                        }}
                      >
                        <div className="text-[11px] font-medium mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {n.kind}
                        </div>
                        <p className="whitespace-pre-wrap">{n.content}</p>
                      </div>
                    ))}
                  </div>
                )}
                {t.clarifications && (
                  <p className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                    <strong>Clarification:</strong> {t.clarifications}
                  </p>
                )}
                {t.source_references.length > 0 && (
                  <div className="text-[11.5px]" style={{ color: "var(--text-muted)" }}>
                    Sources: {t.source_references.map((r) => `p. ${r.page}`).join(", ")}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function RevisionDetailPage() {
  const { revisionId } = useParams<{ revisionId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [actionError, setActionError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const detailQuery = useQuery<{ revision: RevisionDetailDTO }>({
    queryKey: ["revision", revisionId],
    queryFn: () => apiFetch(`/revisions/${revisionId}`),
    enabled: Boolean(revisionId),
    refetchInterval: (query) =>
      query.state.data?.revision.status === "GENERATING" ? 3000 : false,
  });

  const exportMutation = useMutation({
    mutationFn: () =>
      apiFetch<RevisionExportDTO>(`/revisions/${revisionId}/export`, {
        method: "POST",
      }),
    onSuccess: async (res) => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["revision", revisionId] });
      await queryClient.invalidateQueries({ queryKey: ["revisions"] });
      window.open(res.signedPdfUrl, "_blank", "noopener,noreferrer");
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to export revision PDF.",
      );
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: (rev: RevisionDetailDTO) =>
      apiFetch<{ revision: RevisionDetailDTO }>("/revisions", {
        method: "POST",
        body: JSON.stringify({
          documentId: rev.documentId,
          scope: rev.scope,
          scopeId: rev.scopeId,
          mode: rev.mode,
          async: true,
        }),
      }),
    onSuccess: async (res) => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["revisions"] });
      navigate(`/revisions/${res.revision.id}`);
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to regenerate revision.",
      );
    },
  });

  const ttsMutation = useMutation({
    mutationFn: (text: string) =>
      apiFetch<TTSResponseDTO>("/ai/tts", {
        method: "POST",
        body: JSON.stringify({
          text: text.slice(0, 2400),
          languageCode: "en-IN",
        }),
      }),
    onSuccess: (res) => {
      setActionError(null);
      setAudioUrl(`data:${res.mimeType};base64,${res.audioBase64}`);
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Bulbul text-to-speech is unavailable.",
      );
    },
  });

  if (detailQuery.isLoading) {
    return (
      <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
        Loading revision packet…
      </p>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="space-y-4">
        <p className="text-[14px]">Revision not found.</p>
        <Link to="/revisions" className="btn-secondary inline-flex px-3.5 py-2 rounded-md text-[13px]">
          Back to Revision Center
        </Link>
      </div>
    );
  }

  const rev = detailQuery.data.revision;

  return (
    <div className="space-y-6 max-w-4xl">
      <Link
        to="/revisions"
        className="inline-flex items-center gap-1.5 text-[13px]"
        style={{ color: "var(--text-secondary)" }}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Revision Center
      </Link>

      <header className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              {rev.title}
            </h1>
            <div
              className="text-[13px] flex flex-wrap gap-x-3 gap-y-1"
              style={{ color: "var(--text-muted)" }}
            >
              <span>{rev.documentTitle}</span>
              <span>{rev.mode}</span>
              <span>Version {rev.version}</span>
              <span>Status: {rev.status}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {rev.versions.length > 1 && (
              <select
                aria-label="Select revision version"
                value={rev.id}
                onChange={(e) => navigate(`/revisions/${e.target.value}`)}
                className="rounded-md border px-2.5 py-1.5 text-[12.5px]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-primary)",
                }}
              >
                {rev.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version} ({v.status})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={regenerateMutation.isPending}
              onClick={() => regenerateMutation.mutate(rev)}
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>New Version</span>
            </button>

            <Link
              to={`/calendar?documentId=${rev.documentId}&revisionId=${rev.id}`}
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Schedule</span>
            </Link>

            {rev.status === "READY" && rev.content && (
              <>
                <button
                  type="button"
                  disabled={ttsMutation.isPending}
                  onClick={() => ttsMutation.mutate(rev.content!.overview)}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium disabled:opacity-60"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{ttsMutation.isPending ? "Generating…" : "Listen"}</span>
                </button>
                <button
                  type="button"
                  disabled={exportMutation.isPending}
                  onClick={() => exportMutation.mutate()}
                  className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[13px] font-medium disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {exportMutation.isPending ? "Rendering PDF…" : "Export PDF"}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {audioUrl && (
          <div className="surface-subtle rounded-lg p-3 flex items-center gap-3">
            <span className="text-[12px] font-medium" style={{ color: "var(--text-muted)" }}>
              Bulbul Audio
            </span>
            <audio controls src={audioUrl} className="flex-1 h-8" />
          </div>
        )}

        {rev.signedExportUrl && (
          <div className="text-[12.5px]">
            <a
              href={rev.signedExportUrl}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
              style={{ color: "var(--text-secondary)" }}
            >
              Download last exported PDF (signed link expires in 5 min)
            </a>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-md border px-3.5 py-2.5 text-[13px]"
            style={{
              backgroundColor: "var(--danger-bg)",
              borderColor: "var(--danger-border)",
              color: "var(--danger-text)",
            }}
          >
            {actionError}
          </div>
        )}
      </header>

      <section className="surface-card rounded-xl p-6 sm:p-7">
        {rev.status === "GENERATING" ? (
          <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
            Generating revision packet via BullMQ + Sarvam 105B… This page
            refreshes automatically.
          </p>
        ) : rev.status === "FAILED" ? (
          <div className="space-y-2 text-[14px]">
            <div className="font-semibold">Revision generation failed</div>
            <p style={{ color: "var(--text-secondary)" }}>
              {rev.errorMessage ?? "An unexpected error occurred."}
            </p>
          </div>
        ) : rev.content ? (
          rev.content.mode === "QUICK" ? (
            <QuickRevisionView content={rev.content} />
          ) : (
            <DetailedRevisionView content={rev.content} />
          )
        ) : (
          <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
            No revision content recorded yet.
          </p>
        )}
      </section>
    </div>
  );
}
