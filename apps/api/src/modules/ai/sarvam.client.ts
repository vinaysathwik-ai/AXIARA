import { env } from "../../config/env.js";
import { ServiceUnavailableError } from "../../lib/errors.js";

export class SarvamApiError extends Error {
  public readonly statusCode?: number;
  public readonly code: string;
  public readonly retryable: boolean;

  constructor(
    message: string,
    options: { statusCode?: number; code: string; retryable?: boolean },
  ) {
    super(message);
    this.name = "SarvamApiError";
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.retryable = Boolean(options.retryable);
  }
}

export function isSarvamConfigured(): boolean {
  return Boolean(env.SARVAM_API_KEY && env.SARVAM_API_KEY.trim().length > 0);
}

export function requireSarvamApiKey(): string {
  const key = env.SARVAM_API_KEY?.trim();
  if (!key) {
    throw new ServiceUnavailableError(
      "SARVAM_API_KEY is not configured on the server. Add it to .env to enable Sarvam Document AI and Sarvam 105B processing.",
    );
  }
  return key;
}

export function getSarvamHeaders(
  apiKey: string,
  extra?: Record<string, string>,
): Record<string, string> {
  return {
    "api-subscription-key": apiKey,
    ...extra,
  };
}

export async function sarvamFetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 60_000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new SarvamApiError(`Sarvam API request timed out after ${timeoutMs}ms`, {
        code: "SARVAM_TIMEOUT",
        retryable: true,
      });
    }
    throw new SarvamApiError(
      err instanceof Error ? err.message : "Network error calling Sarvam API",
      {
        code: "SARVAM_NETWORK_ERROR",
        retryable: true,
      },
    );
  } finally {
    clearTimeout(timer);
  }
}

export function buildSarvamUrl(path: string): string {
  const base = env.SARVAM_API_BASE_URL.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
}

export async function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
