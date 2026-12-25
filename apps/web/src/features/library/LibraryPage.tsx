import React, { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  FileText,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { DocumentListItemDTO, LibraryOverviewDTO } from "@axiara/shared";
import { apiFetch, ApiClientError } from "../../lib/api";

const TABS = [
  { id: "documents", label: "All Documents" },
  { id: "sessions", label: "Learning Sessions" },
  { id: "notes", label: "Notes" },
  { id: "completed", label: "Completed Topics" },
  { id: "revisions", label: "Revision Materials" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, " ");
}

export function LibraryPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>("documents");
  const [search, setSearch] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [renameTarget, setRenameTarget] = useState<DocumentListItemDTO | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DocumentListItemDTO | null>(null);

  const docsQuery = useQuery<{ documents: DocumentListItemDTO[] }>({
    queryKey: ["documents", search],
    queryFn: () => {
      const params = new URLSearchParams({ page: "1", pageSize: "50" });
      if (search.trim()) params.set("search", search.trim());
      return apiFetch<{ documents: DocumentListItemDTO[] }>(
        `/documents?${params.toString()}`,
      );
    },
  });

  const overviewQuery = useQuery<LibraryOverviewDTO>({
    queryKey: ["library", "overview"],
    queryFn: () => apiFetch<LibraryOverviewDTO>("/library/overview"),
    enabled: activeTab !== "documents",
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      if (customTitle.trim()) {
        form.append("title", customTitle.trim());
      }
      return apiFetch<{ document: DocumentListItemDTO }>("/documents", {
        method: "POST",
        body: form,
      });
    },
    onSuccess: async (data) => {
      setSelectedFile(null);
      setCustomTitle("");
      setUploadError(null);
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      navigate(`/documents/${data.document.id}`);
    },
    onError: (err) => {
      setUploadError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to upload PDF. Please try again.",
      );
    },
  });

  const renameMutation = useMutation({
    mutationFn: (vars: { id: string; title: string }) =>
      apiFetch(`/documents/${vars.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title: vars.title }),
      }),
    onSuccess: async () => {
      setRenameTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/documents/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const handleFilePick = (file: File | undefined) => {
    setUploadError(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      setUploadError("Please choose a valid PDF file (.pdf).");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setUploadError("PDF exceeds the 50 MB upload limit.");
      return;
    }
    setSelectedFile(file);
    if (!customTitle) {
      setCustomTitle(file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim());
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError("Select a PDF file first.");
      return;
    }
    uploadMutation.mutate(selectedFile);
  };

  const documents = docsQuery.data?.documents ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My Library</h1>
          <p
            className="mt-1 text-[14px]"
            style={{ color: "var(--text-secondary)" }}
          >
            Upload educational PDFs, track extraction, and manage your approved
            outlines.
          </p>
        </div>
      </div>

      {/* Library Tabs */}
      <div className="border-b flex items-center gap-1 overflow-x-auto">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="px-3.5 py-2.5 text-[13.5px] font-medium whitespace-nowrap border-b-2 transition-colors"
              style={{
                borderColor: active ? "var(--text-primary)" : "transparent",
                color: active ? "var(--text-primary)" : "var(--text-muted)",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "revisions" ? (
        <div className="surface-card rounded-xl p-5">
          {overviewQuery.isLoading ? (
            <p className="text-[13.5px]" style={{ color: "var(--text-muted)" }}>
              Loading revision materials…
            </p>
          ) : (overviewQuery.data?.revisions.length ?? 0) === 0 ? (
            <div className="space-y-2">
              <p className="text-[13.5px]" style={{ color: "var(--text-secondary)" }}>
                No saved revision packets yet. Generate a Quick or Detailed
                revision in the Revision Center.
              </p>
              <Link
                to="/revisions"
                className="btn-primary inline-flex px-3.5 py-1.5 rounded-md text-[13px] font-medium"
              >
                Open Revision Center
              </Link>
            </div>
          ) : (
            <ul className="divide-y">
              {overviewQuery.data?.revisions.map((r) => (
                <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/revisions/${r.id}`}
                    className="flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium group-hover:underline underline-offset-4 truncate">
                        {r.title}
                      </div>
                      <div className="text-[12.5px] truncate" style={{ color: "var(--text-muted)" }}>
                        {r.documentTitle} · {r.mode} · {r.scope} · v{r.version}
                        {r.hasExportPdf ? " · PDF exported" : ""}
                      </div>
                    </div>
                    <span
                      className="text-[11px] px-2 py-0.5 rounded border shrink-0"
                      style={{ color: "var(--text-secondary)", backgroundColor: "var(--bg-subtle)" }}
                    >
                      {r.status}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : activeTab === "sessions" ? (
        <div className="surface-card rounded-xl p-5">
          {overviewQuery.isLoading ? (
            <p className="text-[13.5px]" style={{ color: "var(--text-muted)" }}>
              Loading learning sessions…
            </p>
          ) : (overviewQuery.data?.sessions.length ?? 0) === 0 ? (
            <p className="text-[13.5px]" style={{ color: "var(--text-secondary)" }}>
              No study sessions recorded yet. Open a topic to begin learning.
            </p>
          ) : (
            <ul className="divide-y">
              {overviewQuery.data?.sessions.map((s) => (
                <li key={s.topicId} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/documents/${s.documentId}/learn/${s.topicId}`}
                    className="flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium group-hover:underline underline-offset-4 truncate">
                        {s.topicTitle}
                      </div>
                      <div className="text-[12.5px] truncate" style={{ color: "var(--text-muted)" }}>
                        {s.documentTitle} · {s.chapterTitle}
                      </div>
                    </div>
                    <span className="text-[11.5px] px-2 py-0.5 rounded border shrink-0" style={{ color: "var(--text-secondary)", backgroundColor: "var(--bg-subtle)" }}>
                      {formatStatusLabel(s.status)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : activeTab === "notes" ? (
        <div className="space-y-3">
          {overviewQuery.isLoading ? (
            <p className="text-[13.5px]" style={{ color: "var(--text-muted)" }}>
              Loading your notes…
            </p>
          ) : (overviewQuery.data?.notes.length ?? 0) === 0 ? (
            <div className="surface-card rounded-xl p-6 text-[13.5px]" style={{ color: "var(--text-secondary)" }}>
              No personal notes saved yet. Add definitions, explanations, or notes inside any topic.
            </div>
          ) : (
            overviewQuery.data?.notes.map((n) => (
              <Link
                key={n.id}
                to={`/documents/${n.documentId}/learn/${n.topicId}`}
                className="block surface-card rounded-xl p-4 space-y-1.5 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold">{n.topicTitle}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded border" style={{ color: "var(--text-muted)" }}>
                    {n.kind}
                  </span>
                </div>
                <p className="text-[13px] line-clamp-3" style={{ color: "var(--text-secondary)" }}>
                  {n.content}
                </p>
                <div className="text-[11.5px]" style={{ color: "var(--text-muted)" }}>
                  {n.documentTitle} · Updated {new Date(n.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </div>
              </Link>
            ))
          )}
        </div>
      ) : activeTab === "completed" ? (
        <div className="surface-card rounded-xl p-5">
          {overviewQuery.isLoading ? (
            <p className="text-[13.5px]" style={{ color: "var(--text-muted)" }}>
              Loading completed topics…
            </p>
          ) : (overviewQuery.data?.completedTopics.length ?? 0) === 0 ? (
            <p className="text-[13.5px]" style={{ color: "var(--text-secondary)" }}>
              No completed topics yet. Mark topics Completed as you master them.
            </p>
          ) : (
            <ul className="divide-y">
              {overviewQuery.data?.completedTopics.map((c) => (
                <li key={c.topicId} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/documents/${c.documentId}/learn/${c.topicId}`}
                    className="flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium group-hover:underline underline-offset-4 truncate">
                        {c.topicTitle}
                      </div>
                      <div className="text-[12.5px] truncate" style={{ color: "var(--text-muted)" }}>
                        {c.documentTitle} · {c.chapterTitle}
                      </div>
                    </div>
                    {c.completedAt && (
                      <span className="text-[12px] shrink-0" style={{ color: "var(--text-muted)" }}>
                        {new Date(c.completedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Upload Panel */}
          <form
            onSubmit={handleUploadSubmit}
            className="surface-card rounded-xl p-5 space-y-4"
          >
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFilePick(e.dataTransfer.files[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-dashed p-6 text-center cursor-pointer transition-colors"
              style={{
                backgroundColor: dragActive
                  ? "var(--bg-hover)"
                  : "var(--bg-subtle)",
                borderColor: dragActive
                  ? "var(--border-strong)"
                  : "var(--border-subtle)",
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => handleFilePick(e.target.files?.[0])}
              />
              <Upload
                className="w-5 h-5 mx-auto mb-2"
                style={{ color: "var(--text-muted)" }}
                strokeWidth={1.75}
              />
              {selectedFile ? (
                <div className="space-y-0.5">
                  <div className="text-[13.5px] font-medium">
                    {selectedFile.name}
                  </div>
                  <div
                    className="text-[12px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {formatBytes(selectedFile.size)} · Click to choose another PDF
                  </div>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <div className="text-[13.5px] font-medium">
                    Drop a PDF here, or click to browse
                  </div>
                  <div
                    className="text-[12px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Stored privately in S3-compatible object storage · Max 50 MB
                  </div>
                </div>
              )}
            </div>

            {selectedFile && (
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="doc-title"
                    className="block text-[12.5px] font-medium mb-1"
                  >
                    Document title
                  </label>
                  <input
                    id="doc-title"
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. Data Structures Lecture Notes"
                    className="w-full rounded-md border px-3 py-2 text-[13.5px]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={uploadMutation.isPending}
                  className="btn-primary px-4 py-2 rounded-md text-[13.5px] font-medium disabled:opacity-60"
                >
                  {uploadMutation.isPending ? "Uploading…" : "Upload PDF"}
                </button>
              </div>
            )}

            {uploadError && (
              <div
                role="alert"
                className="rounded-md border px-3 py-2 text-[13px]"
                style={{
                  backgroundColor: "var(--danger-bg)",
                  borderColor: "var(--danger-border)",
                  color: "var(--danger-text)",
                }}
              >
                {uploadError}
              </div>
            )}
          </form>

          {/* Search bar */}
          <div className="relative max-w-sm">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents…"
              className="w-full rounded-md border pl-9 pr-3 py-2 text-[13.5px]"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {/* Document list */}
          {docsQuery.isLoading ? (
            <p className="text-[13.5px]" style={{ color: "var(--text-muted)" }}>
              Loading your library…
            </p>
          ) : documents.length === 0 ? (
            <div className="surface-card rounded-xl p-8 text-center space-y-1.5">
              <FileText
                className="w-5 h-5 mx-auto mb-1"
                style={{ color: "var(--text-muted)" }}
              />
              <p className="text-[14px] font-medium">No documents yet</p>
              <p
                className="text-[13px]"
                style={{ color: "var(--text-secondary)" }}
              >
                Upload a textbook chapter or lecture PDF above to begin
                building your workspace.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {documents.map((doc) => (
                <article
                  key={doc.id}
                  className="surface-card rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/documents/${doc.id}`}
                        className="text-[15px] font-semibold tracking-tight hover:underline underline-offset-4 truncate"
                      >
                        {doc.title}
                      </Link>
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded border"
                        style={{
                          backgroundColor: "var(--bg-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {formatStatusLabel(doc.processingStatus)}
                      </span>
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded border"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-muted)",
                        }}
                      >
                        Outline: {doc.outlineStatus}
                      </span>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>{formatBytes(doc.fileSizeBytes)}</span>
                      <span>{doc.chaptersCount} chapters</span>
                      <span>{doc.topicsCount} topics</span>
                      <span>{doc.progressPercent}% complete</span>
                      <span>
                        Uploaded{" "}
                        {new Date(doc.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {doc.topicsCount > 0 && (
                      <Link
                        to={`/documents/${doc.id}/learn`}
                        className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium"
                      >
                        <span>Study</span>
                      </Link>
                    )}
                    <Link
                      to={`/documents/${doc.id}`}
                      className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium"
                    >
                      <span>Open</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTarget(doc);
                        setRenameValue(doc.title);
                      }}
                      className="btn-secondary p-1.5 rounded-md"
                      aria-label={`Rename ${doc.title}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(doc)}
                      className="btn-secondary p-1.5 rounded-md"
                      aria-label={`Delete ${doc.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="surface-card rounded-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Rename document</h2>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="p-1"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-[14px]"
              style={{
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="btn-secondary px-3.5 py-2 rounded-md text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!renameValue.trim() || renameMutation.isPending}
                onClick={() =>
                  renameMutation.mutate({
                    id: renameTarget.id,
                    title: renameValue.trim(),
                  })
                }
                className="btn-primary px-3.5 py-2 rounded-md text-[13px] font-medium disabled:opacity-60"
              >
                Save title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="surface-card rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-[16px] font-semibold">Delete document?</h2>
            <p
              className="text-[13.5px] leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              This permanently removes <strong>{deleteTarget.title}</strong>,
              its stored PDF file, extracted chapters, topics, personal notes,
              and revisions. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-secondary px-3.5 py-2 rounded-md text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                className="px-3.5 py-2 rounded-md text-[13px] font-medium border disabled:opacity-60"
                style={{
                  backgroundColor: "var(--danger-bg)",
                  borderColor: "var(--danger-border)",
                  color: "var(--danger-text)",
                }}
              >
                {deleteMutation.isPending ? "Deleting…" : "Delete permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
