import { Router } from "express";
import { updateProfileSchema } from "@axiara/shared";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { updateMeController } from "./users.controller.js";

export const usersRouter = Router();

usersRouter.use(requireAuth);
usersRouter.patch("/me", validateBody(updateProfileSchema), updateMeController);
