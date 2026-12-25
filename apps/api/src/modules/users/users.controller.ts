import type { Response } from "express";
import type { UpdateProfileInput } from "@recallx/shared";
import { sendSuccess } from "../../lib/response.js";
import type { AuthenticatedRequest } from "../../middleware/auth.js";
import { updateUserProfile } from "./users.service.js";

export async function updateMeController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const input = req.body as UpdateProfileInput;
  const user = await updateUserProfile(req.authUser!.id, input);
  sendSuccess(res, { user }, 200);
}
