import rateLimit from "express-rate-limit";
import { isTest } from "../config/env.js";

/**
 * General API rate limiter to prevent abuse without affecting normal studying.
 */
export const generalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 2000 : 400,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === "/health" || req.path === "/ready",
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please slow down and try again shortly.",
    },
  },
});

/**
 * Stricter rate limiter for expensive AI generation & TTS routes.
 */
export const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 1000 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "AI_RATE_LIMITED",
      message: "Too many AI requests. Please wait a moment before trying again.",
    },
  },
});
