import type { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import multer from "multer";
import type { ApiErrorBody } from "@recallx/shared";
import { AppError, NotFoundError } from "../lib/errors.js";
import { logger } from "../config/logger.js";
import { isProduction } from "../config/env.js";

export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = res.locals.requestId as string | undefined;

  let statusCode = 500;
  let code = "INTERNAL_SERVER_ERROR";
  let message = "An unexpected error occurred.";
  let details: unknown = undefined;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof multer.MulterError) {
    statusCode = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    code = err.code;
    message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Uploaded PDF exceeds the maximum allowed file size."
        : err.message;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      statusCode = 409;
      code = "CONFLICT";
      message = "A record with this unique value already exists.";
    } else if (err.code === "P2025") {
      statusCode = 404;
      code = "NOT_FOUND";
      message = "The requested record was not found.";
    }
  } else if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    statusCode = 400;
    code = "INVALID_JSON";
    message = "Malformed JSON request body.";
  }

  if (statusCode >= 500) {
    logger.error(
      {
        err,
        requestId,
        method: req.method,
        path: req.path,
      },
      "Unhandled API error",
    );
    if (isProduction) {
      message = "An unexpected error occurred.";
      details = undefined;
    }
  } else {
    logger.warn(
      {
        code,
        statusCode,
        requestId,
        method: req.method,
        path: req.path,
      },
      message,
    );
  }

  const body: ApiErrorBody = {
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
    meta: {
      requestId,
    },
  };

  res.status(statusCode).json(body);
}
