import { Router } from "express";
import rateLimit from "express-rate-limit";
import { loginSchema, registerSchema } from "@recallx/shared";
import { isTest } from "../../config/env.js";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import {
  loginController,
  logoutController,
  meController,
  registerController,
} from "./auth.controller.js";

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 1000 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many authentication attempts. Please try again shortly.",
    },
  },
});

export const authRouter = Router();

authRouter.post(
  "/register",
  authRateLimiter,
  validateBody(registerSchema),
  registerController,
);
authRouter.post(
  "/login",
  authRateLimiter,
  validateBody(loginSchema),
  loginController,
);
authRouter.post("/logout", logoutController);
authRouter.get("/me", requireAuth, meController);
