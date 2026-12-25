import type { Response } from "express";
import type { ApiSuccess } from "@recallx/shared";

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: Omit<NonNullable<ApiSuccess<T>["meta"]>, "requestId">,
): Response {
  const payload: ApiSuccess<T> = {
    success: true,
    data,
    meta: {
      requestId: res.locals.requestId as string | undefined,
      ...meta,
    },
  };
  return res.status(statusCode).json(payload);
}
