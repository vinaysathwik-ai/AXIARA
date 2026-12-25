import { Router, type Response } from "express";
import {
  createRevisionScheduleSchema,
  listSchedulesQuerySchema,
  updateRevisionScheduleSchema,
  type CreateRevisionScheduleInput,
  type ListSchedulesQuery,
  type UpdateRevisionScheduleInput,
} from "@axiara/shared";
import { requireAuth, type AuthenticatedRequest } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import { sendSuccess } from "../../lib/response.js";
import {
  createRevisionSchedule,
  deleteRevisionSchedule,
  listRevisionSchedules,
  updateRevisionSchedule,
} from "./revision-schedules.service.js";

export const revisionSchedulesRouter = Router();
revisionSchedulesRouter.use(requireAuth);

revisionSchedulesRouter.get(
  "/",
  validateQuery(listSchedulesQuerySchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const query = (res.locals.validatedQuery ?? {}) as ListSchedulesQuery;
    const schedules = await listRevisionSchedules(req.authUser!.id, query);
    sendSuccess(res, { schedules }, 200);
  },
);

revisionSchedulesRouter.post(
  "/",
  validateBody(createRevisionScheduleSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as CreateRevisionScheduleInput;
    const schedule = await createRevisionSchedule(req.authUser!.id, body);
    sendSuccess(res, { schedule }, 201);
  },
);

revisionSchedulesRouter.patch(
  "/:scheduleId",
  validateBody(updateRevisionScheduleSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as UpdateRevisionScheduleInput;
    const schedule = await updateRevisionSchedule(
      req.authUser!.id,
      String(req.params.scheduleId),
      body,
    );
    sendSuccess(res, { schedule }, 200);
  },
);

revisionSchedulesRouter.delete(
  "/:scheduleId",
  async (req: AuthenticatedRequest, res: Response) => {
    const result = await deleteRevisionSchedule(
      req.authUser!.id,
      String(req.params.scheduleId),
    );
    sendSuccess(res, result, 200);
  },
);
