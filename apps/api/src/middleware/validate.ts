import type { Request, Response, NextFunction } from "express";
import type { ZodTypeAny } from "zod";
import { ValidationError } from "../lib/errors.js";

export function validateBody(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(
        new ValidationError("Request body validation failed.", {
          fields: result.error.flatten().fieldErrors,
        }),
      );
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery<T extends ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(
        new ValidationError("Query parameter validation failed.", {
          fields: result.error.flatten().fieldErrors,
        }),
      );
      return;
    }
    res.locals.validatedQuery = result.data;
    next();
  };
}
