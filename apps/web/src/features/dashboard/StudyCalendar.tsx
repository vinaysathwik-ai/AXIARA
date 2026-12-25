import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarDayDTO, CalendarMonthDTO } from "@recallx/shared";
import { apiFetch } from "../../lib/api";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatMonthParam(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatTodayKey(): string {
  const now = new Date();
  return formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

export function StudyCalendar({ compact = false }: { compact?: boolean }) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string>(formatTodayKey);

  const monthParam = formatMonthParam(cursor);
  const calendarQuery = useQuery<CalendarMonthDTO>({
    queryKey: ["calendar", monthParam],
    queryFn: () => apiFetch<CalendarMonthDTO>(`/calendar?month=${monthParam}`),
  });

  const dayMap = useMemo(() => {
    const map = new Map<string, CalendarDayDTO>();
    for (const day of calendarQuery.data?.days ?? []) {
      map.set(day.date, day);
    }
    return map;
  }, [calendarQuery.data]);

  const year = cursor.getFullYear();
  const monthIndex = cursor.getMonth();
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthLabel = cursor.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const todayKey = formatTodayKey();
  const selectedDay = dayMap.get(selectedDate);

  const shiftMonth = (delta: number) => {
    setCursor(new Date(year, monthIndex + delta, 1));
  };

  return (
    <div className="surface-card rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-[14px] font-semibold tracking-tight">
            Study Calendar
          </h2>
          <p
            className="text-[12.5px]"
            style={{ color: "var(--text-muted)" }}
          >
            {monthLabel}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="btn-secondary p-1.5 rounded-md"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="btn-secondary p-1.5 rounded-md"
            aria-label="Next month"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="text-center text-[11px] font-medium py-1"
            style={{ color: "var(--text-muted)" }}
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: firstWeekday }).map((_, idx) => (
          <div key={`pad-${idx}`} className={compact ? "h-9" : "h-12"} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const dayNum = idx + 1;
          const dateKey = formatDateKey(year, monthIndex, dayNum);
          const entry = dayMap.get(dateKey);
          const hasActivity = Boolean(
            entry &&
              (entry.lessonsStudiedCount > 0 ||
                entry.revisionsScheduledCount > 0 ||
                entry.revisionsCompletedCount > 0),
          );
          const isSelected = selectedDate === dateKey;
          const isToday = todayKey === dateKey;

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => setSelectedDate(dateKey)}
              className={`${compact ? "h-9" : "h-12"} rounded-md border flex flex-col items-center justify-center gap-0.5 text-[12.5px] transition-colors`}
              style={{
                backgroundColor: isSelected
                  ? "var(--accent)"
                  : hasActivity
                    ? "var(--bg-subtle)"
                    : "transparent",
                color: isSelected
                  ? "var(--accent-fg)"
                  : isToday
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                borderColor: isSelected
                  ? "var(--accent)"
                  : isToday
                    ? "var(--border-strong)"
                    : "transparent",
                fontWeight: isSelected || isToday ? 600 : 400,
              }}
              aria-label={`Select ${dateKey}`}
            >
              <span>{dayNum}</span>
              {hasActivity && (
                <span
                  className="text-[9px] leading-none tracking-tighter"
                  style={{
                    color: isSelected
                      ? "var(--accent-fg)"
                      : "var(--text-muted)",
                  }}
                >
                  {(entry?.lessonsStudiedCount ?? 0) +
                    (entry?.revisionsScheduledCount ?? 0) +
                    (entry?.revisionsCompletedCount ?? 0)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected day activity detail */}
      <div className="mt-4 pt-4 border-t">
        <div className="text-[12.5px] font-medium mb-2">{selectedDate}</div>
        {calendarQuery.isLoading ? (
          <p className="text-[12.5px]" style={{ color: "var(--text-muted)" }}>
            Loading calendar activity…
          </p>
        ) : !selectedDay ||
          (selectedDay.lessons.length === 0 &&
            selectedDay.revisions.length === 0) ? (
          <p className="text-[12.5px]" style={{ color: "var(--text-muted)" }}>
            No recorded lessons or revisions for this date yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {selectedDay.lessons.map((lesson) => (
              <div
                key={`${lesson.topicId}-${lesson.studiedAt}`}
                className="surface-subtle rounded-md px-3 py-2 text-[12.5px]"
              >
                <div className="font-medium">{lesson.topicTitle}</div>
                <div style={{ color: "var(--text-muted)" }}>
                  {lesson.documentTitle} · {lesson.chapterTitle}
                </div>
              </div>
            ))}
            {selectedDay.revisions.map((rev) => (
              <div
                key={rev.scheduleId}
                className="surface-subtle rounded-md px-3 py-2 text-[12.5px]"
              >
                <div className="font-medium">
                  Revision: {rev.topicTitle ?? rev.documentTitle}
                </div>
                <div style={{ color: "var(--text-muted)" }}>
                  Status: {rev.status.toLowerCase()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
