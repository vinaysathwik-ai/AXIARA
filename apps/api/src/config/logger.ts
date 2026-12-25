import pino from "pino";
import { env, isProduction, isTest } from "./env.js";

export const logger = pino({
  level: isTest ? "silent" : env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['api-subscription-key']",
      "res.headers['set-cookie']",
      "password",
      "passwordHash",
      "token",
      "tokenHash",
    ],
    censor: "[REDACTED]",
  },
  ...(isProduction || isTest
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "SYS:HH:MM:ss",
            ignore: "pid,hostname",
          },
        },
      }),
});
