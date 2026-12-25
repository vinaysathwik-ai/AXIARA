import { Router, type Response } from "express";
import {
  createRevisionSchema,
  listRevisionsQuerySchema,
  type CreateRevisionInput,
  type ListRevisionsQuery,
} from "@axiara/shared";
import { requireAuth, type AuthenticatedRequest } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import { sendSuccess } from "../../lib/response.js";
import {
  createRevision,
  exportRevisionToPdf,
  getRevisionDetail,
  listRevisions,
} from "./revisions.service.js";

export const revisionsRouter = Router();
revisionsRouter.use(requireAuth);

revisionsRouter.post(
  "/",
  validateBody(createRevisionSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as CreateRevisionInput;
    const revision = await createRevision(req.authUser!.id, body);
    sendSuccess(res, { revision }, revision.status === "READY" ? 201 : 202);
  },
);

revisionsRouter.get(
  "/",
  validateQuery(listRevisionsQuerySchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const query = (res.locals.validatedQuery ?? {}) as ListRevisionsQuery;
    const revisions = await listRevisions(req.authUser!.id, query);
    sendSuccess(res, { revisions }, 200);
  },
);

revisionsRouter.get(
  "/:revisionId",
  async (req: AuthenticatedRequest, res: Response) => {
    const revision = await getRevisionDetail(
      req.authUser!.id,
      String(req.params.revisionId),
    );
    sendSuccess(res, { revision }, 200);
  },
);

revisionsRouter.post(
  "/:revisionId/export",
  async (req: AuthenticatedRequest, res: Response) => {
    const result = await exportRevisionToPdf(
      req.authUser!.id,
      String(req.params.revisionId),
    );
    sendSuccess(res, result, 200);
  },
);
