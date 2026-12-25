import type { Request, Response } from "express";
import type { LoginInput, RegisterInput } from "@recallx/shared";
import { env, isProduction } from "../../config/env.js";
import { sendSuccess } from "../../lib/response.js";
import type { AuthenticatedRequest } from "../../middleware/auth.js";
import { loginUser, registerUser, revokeSession } from "./auth.service.js";

function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(env.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(env.SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  });
}

export async function registerController(
  req: Request,
  res: Response,
): Promise<void> {
  const input = req.body as RegisterInput;
  const result = await registerUser(input, {
    userAgent: req.header("user-agent"),
    ipAddress: req.ip,
  });
  setSessionCookie(res, result.sessionToken, result.expiresAt);
  sendSuccess(res, { user: result.user }, 201);
}

export async function loginController(
  req: Request,
  res: Response,
): Promise<void> {
  const input = req.body as LoginInput;
  const result = await loginUser(input, {
    userAgent: req.header("user-agent"),
    ipAddress: req.ip,
  });
  setSessionCookie(res, result.sessionToken, result.expiresAt);
  sendSuccess(res, { user: result.user }, 200);
}

export async function logoutController(
  req: Request,
  res: Response,
): Promise<void> {
  const token = req.cookies?.[env.SESSION_COOKIE_NAME] as string | undefined;
  await revokeSession(token);
  clearSessionCookie(res);
  sendSuccess(res, { loggedOut: true }, 200);
}

export async function meController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  sendSuccess(res, { user: req.authUser }, 200);
}
