import { Router } from "express";
import { calendarQuerySchema } from "@recallx/shared";
import { requireAuth } from "../../middleware/auth.js";
import { validateQuery } from "../../middleware/validate.js";
import {
  calendarController,
  dashboardSummaryController,
} from "./dashboard.controller.js";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);
dashboardRouter.get("/summary", dashboardSummaryController);

export const calendarRouter = Router();
calendarRouter.use(requireAuth);
calendarRouter.get("/", validateQuery(calendarQuerySchema), calendarController);
