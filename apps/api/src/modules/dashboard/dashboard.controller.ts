import type { Response } from "express";
import type { CalendarQuery } from "@recallx/shared";
import { sendSuccess } from "../../lib/response.js";
import type { AuthenticatedRequest } from "../../middleware/auth.js";
import { getCalendarMonth, getDashboardSummary } from "./dashboard.service.js";

export async function dashboardSummaryController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const summary = await getDashboardSummary(
    req.authUser!.id,
    req.authUser!.name,
  );
  sendSuccess(res, summary, 200);
}

export async function calendarController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const query = (res.locals.validatedQuery ?? {}) as CalendarQuery;
  const calendar = await getCalendarMonth(req.authUser!.id, query.month);
  sendSuccess(res, calendar, 200);
}
