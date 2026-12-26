import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import { env, isTest } from "./config/env.js";
import { logger } from "./config/logger.js";
import { prisma } from "./lib/prisma.js";
import { sendSuccess } from "./lib/response.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { aiRateLimiter, generalApiLimiter } from "./middleware/rateLimit.js";
import { isSarvamConfigured } from "./modules/ai/sarvam.client.js";
import { createRedisConnection } from "./modules/jobs/queues.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import {
  calendarRouter,
  dashboardRouter,
} from "./modules/dashboard/dashboard.routes.js";
import { documentsRouter } from "./modules/documents/documents.routes.js";
import {
  diagramsRouter,
  notesRouter,
  topicsRouter,
} from "./modules/learning-content/learning.routes.js";
import { aiRouter } from "./modules/ai/ai.routes.js";
import { libraryRouter } from "./modules/library/library.routes.js";
import { revisionsRouter } from "./modules/revisions/revisions.routes.js";
import { revisionSchedulesRouter } from "./modules/revision-schedules/revision-schedules.routes.js";

export function createApp(): express.Express {
  const app = express();

  if (env.TRUST_PROXY > 0) {
    app.set("trust proxy", env.TRUST_PROXY);
  }

  app.use(requestIdMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "same-site" },
    }),
  );

  const allowedOrigins = env.WEB_ORIGIN.split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());

  if (!isTest) {
    app.use(
      pinoHttp({
        logger,
        genReqId: (_req, res) => String(res.locals.requestId ?? ""),
        autoLogging: {
          ignore: (req) => req.url === "/api/health",
        },
      }),
    );
  }

  // Health endpoint
  app.get("/api/health", async (_req, res) => {
    let dbStatus: "ok" | "error" = "ok";
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = "error";
    }

    sendSuccess(
      res,
      {
        status: dbStatus === "ok" ? "ok" : "degraded",
        service: "axiara-api",
        database: dbStatus,
        timestamp: new Date().toISOString(),
      },
      dbStatus === "ok" ? 200 : 503,
    );
  });

  // Readiness endpoint (checks DB, Redis, and boolean AI config without exposing secrets)
  app.get("/api/ready", async (_req, res) => {
    let dbStatus: "ok" | "error" = "ok";
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = "error";
    }

    let redisStatus: "ok" | "error" = "ok";
    const redis = createRedisConnection();
    try {
      const ping = await Promise.race([
        redis.ping(),
        new Promise<string>((_, reject) =>
          setTimeout(() => reject(new Error("timeout")), 1500),
        ),
      ]);
      if (ping !== "PONG") redisStatus = "error";
    } catch {
      redisStatus = "error";
    } finally {
      redis.disconnect();
    }

    const healthy = dbStatus === "ok" && redisStatus === "ok";
    sendSuccess(
      res,
      {
        status: healthy ? "ready" : "degraded",
        service: "axiara-api",
        checks: {
          database: dbStatus,
          redis: redisStatus,
          sarvamConfigured: isSarvamConfigured(),
        },
        timestamp: new Date().toISOString(),
      },
      healthy ? 200 : 503,
    );
  });

  // Apply general rate limiting across API routes
  app.use("/api", generalApiLimiter);

  // Domain module routes
  app.use("/api/auth", authRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/calendar", calendarRouter);
  app.use("/api/documents", documentsRouter);
  app.use("/api/topics", topicsRouter);
  app.use("/api/notes", notesRouter);
  app.use("/api/diagrams", diagramsRouter);
  app.use("/api/ai", aiRateLimiter, aiRouter);
  app.use("/api/library", libraryRouter);
  app.use("/api/revisions", revisionsRouter);
  app.use("/api/revision-schedules", revisionSchedulesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
