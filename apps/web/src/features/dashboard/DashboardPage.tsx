import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, CalendarClock, Clock, FilePlus2 } from "lucide-react";
import type { DashboardSummaryDTO } from "@axiara/shared";
import { useAuth } from "../../app/AuthContext";
import { apiFetch } from "../../lib/api";
import { StudyCalendar } from "./StudyCalendar";

export function DashboardPage() {
  const { dashboardGreetingRef } = useAuth();
  const [cachedHeader, setCachedHeader] = useState(dashboardGreetingRef.current);

  const summaryQuery = useQuery<DashboardSummaryDTO>({
    queryKey: ["dashboard", "summary"],
    queryFn: () => apiFetch<DashboardSummaryDTO>("/dashboard/summary"),
    staleTime: 30_000,
  });

  // Refresh greeting & quote when newly entering dashboard (ref empty),
  // keep stable while navigating across pages in the same session visit.
  useEffect(() => {
    if (summaryQuery.data && !dashboardGreetingRef.current) {
      const next = {
        greeting: summaryQuery.data.greeting,
        quote: summaryQuery.data.quote,
      };
      dashboardGreetingRef.current = next;
      setCachedHeader(next);
    }
  }, [summaryQuery.data, dashboardGreetingRef]);

  const greeting = cachedHeader?.greeting ?? summaryQuery.data?.greeting ?? "Welcome back";
  const quote = cachedHeader?.quote ?? summaryQuery.data?.quote;
  const stats = summaryQuery.data?.stats;

  return (
    <div className="space-y-8">
      {/* Welcome Section */}
      <section className="surface-card rounded-xl p-6 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight">
              {greeting}
            </h1>
            {quote && (
              <blockquote
                className="text-[14px] leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                “{quote.text}”{" "}
                <span style={{ color: "var(--text-muted)" }}>
                  — {quote.author}
                </span>
              </blockquote>
            )}
          </div>
          <Link
            to="/library"
            className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-[13.5px] font-medium shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Start Learning</span>
          </Link>
        </div>

        {/* Compact Workspace Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t">
          {[
            { label: "Documents", value: stats?.documentsCount ?? 0 },
            {
              label: "Topics Completed",
              value: `${stats?.topicsCompleted ?? 0} / ${stats?.topicsTotal ?? 0}`,
            },
            { label: "Personal Notes", value: stats?.notesCount ?? 0 },
            {
              label: "Upcoming Revisions",
              value: stats?.upcomingRevisionsCount ?? 0,
            },
          ].map((stat) => (
            <div key={stat.label}>
              <div
                className="text-[12px]"
                style={{ color: "var(--text-muted)" }}
              >
                {stat.label}
              </div>
              <div className="text-[18px] font-semibold tracking-tight mt-0.5 tabular-nums">
                {summaryQuery.isLoading ? "—" : stat.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {summaryQuery.isError && (
        <div
          className="rounded-lg border px-4 py-3 text-[13.5px]"
          style={{
            backgroundColor: "var(--danger-bg)",
            borderColor: "var(--danger-border)",
            color: "var(--danger-text)",
          }}
        >
          Unable to load dashboard data. Verify the API server is running and
          try refreshing.
        </div>
      )}

      {/* Main two-column workspace grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="lg:col-span-6 space-y-6">
          {/* Pending Topics */}
          <section className="surface-card rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BookOpen
                  className="w-4 h-4"
                  style={{ color: "var(--text-muted)" }}
                  strokeWidth={1.75}
                />
                <h2 className="text-[14px] font-semibold tracking-tight">
                  Pending Topics
                </h2>
              </div>
              <Link
                to="/library"
                className="text-[12.5px] font-medium inline-flex items-center gap-1"
                style={{ color: "var(--text-secondary)" }}
              >
                Library <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            {summaryQuery.isLoading ? (
              <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Loading topics…
              </p>
            ) : (summaryQuery.data?.pendingTopics.length ?? 0) === 0 ? (
              <div className="surface-subtle rounded-lg p-4 text-[13px] space-y-1.5">
                <p className="font-medium">No pending topics yet</p>
                <p style={{ color: "var(--text-secondary)" }}>
                  Once you upload a PDF and approve its chapter outline,
                  unfinished topics will appear here for quick access.
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {summaryQuery.data?.pendingTopics.map((topic) => (
                  <li key={topic.topicId} className="py-2.5 first:pt-0 last:pb-0">
                    <Link
                      to={`/documents/${topic.documentId}/learn/${topic.topicId}`}
                      className="flex items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium truncate group-hover:underline underline-offset-4">
                          {topic.topicTitle}
                        </div>
                        <div
                          className="text-[12px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {topic.documentTitle} · {topic.chapterTitle}
                        </div>
                      </div>
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded border shrink-0"
                        style={{
                          color: "var(--text-secondary)",
                          backgroundColor: "var(--bg-subtle)",
                        }}
                      >
                        {topic.status.replace("_", " ")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Revision Reminders */}
          <section className="surface-card rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <CalendarClock
                  className="w-4 h-4"
                  style={{ color: "var(--text-muted)" }}
                  strokeWidth={1.75}
                />
                <h2 className="text-[14px] font-semibold tracking-tight">
                  Revision Reminders
                </h2>
              </div>
              <Link
                to="/calendar"
                className="text-[12.5px] font-medium inline-flex items-center gap-1"
                style={{ color: "var(--text-secondary)" }}
              >
                Schedule <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            {summaryQuery.isLoading ? (
              <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Loading reminders…
              </p>
            ) : (summaryQuery.data?.revisionReminders.length ?? 0) === 0 ? (
              <div className="surface-subtle rounded-lg p-4 text-[13px] space-y-1.5">
                <p className="font-medium">No upcoming revisions scheduled</p>
                <p style={{ color: "var(--text-secondary)" }}>
                  Scheduled revision sessions for your documents and topics will
                  appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {summaryQuery.data?.revisionReminders.map((rem) => (
                  <li key={rem.scheduleId} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="text-[13.5px] font-medium">
                      {rem.topicTitle ?? rem.documentTitle}
                    </div>
                    <div
                      className="text-[12px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Scheduled for{" "}
                      {new Date(rem.scheduledFor).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-6 space-y-6">
          {/* Recent Lessons */}
          <section className="surface-card rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Clock
                  className="w-4 h-4"
                  style={{ color: "var(--text-muted)" }}
                  strokeWidth={1.75}
                />
                <h2 className="text-[14px] font-semibold tracking-tight">
                  Recent Lessons
                </h2>
              </div>
            </div>

            {summaryQuery.isLoading ? (
              <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Loading recent activity…
              </p>
            ) : (summaryQuery.data?.recentLessons.length ?? 0) === 0 ? (
              <div className="surface-subtle rounded-lg p-4 text-[13px] space-y-1.5">
                <p className="font-medium">No study sessions yet</p>
                <p style={{ color: "var(--text-secondary)" }}>
                  Your most recently opened topics will be tracked here so you
                  can pick up exactly where you left off.
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {summaryQuery.data?.recentLessons.map((lesson) => (
                  <li key={lesson.topicId} className="py-2.5 first:pt-0 last:pb-0">
                    <Link
                      to={`/documents/${lesson.documentId}/learn/${lesson.topicId}`}
                      className="flex items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium truncate group-hover:underline underline-offset-4">
                          {lesson.topicTitle}
                        </div>
                        <div
                          className="text-[12px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {lesson.documentTitle} · {lesson.chapterTitle}
                        </div>
                      </div>
                      <span
                        className="text-[11.5px] shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {new Date(lesson.lastActivityAt).toLocaleDateString(
                          "en-US",
                          { month: "short", day: "numeric" },
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Interactive Study Calendar */}
          <StudyCalendar compact />
        </div>
      </div>
    </div>
  );
}
