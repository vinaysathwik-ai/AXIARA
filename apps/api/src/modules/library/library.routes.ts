import { Router, type Response } from "express";
import { requireAuth, type AuthenticatedRequest } from "../../middleware/auth.js";
import { sendSuccess } from "../../lib/response.js";
import { getLibraryOverview } from "./library.service.js";

export const libraryRouter = Router();
libraryRouter.use(requireAuth);

libraryRouter.get(
  "/overview",
  async (req: AuthenticatedRequest, res: Response) => {
    const overview = await getLibraryOverview(req.authUser!.id);
    sendSuccess(res, overview, 200);
  },
);
