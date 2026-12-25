import type { Request, Response, NextFunction } from "express";
import type { UserDTO } from "@recallx/shared";
import { env } from "../config/env.js";
import { UnauthorizedError } from "../lib/errors.js";
import { getSessionWithUser } from "../modules/auth/auth.service.js";

export interface AuthenticatedRequest extends Request {
  authUser?: UserDTO;
  sessionId?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.cookies?.[env.SESSION_COOKIE_NAME] as string | undefined;
  if (!token) {
    next(new UnauthorizedError("Authentication required."));
    return;
  }

  const session = await getSessionWithUser(token);
  if (!session) {
    next(new UnauthorizedError("Your session has expired. Please sign in again."));
    return;
  }

  req.authUser = session.user;
  req.sessionId = session.sessionId;
  next();
}
