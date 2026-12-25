import type { ZodType, ZodTypeDef } from "zod";
import { env } from "../../config/env.js";
import {
  SarvamApiError,
  buildSarvamUrl,
  getSarvamHeaders,
  requireSarvamApiKey,
  sarvamFetchWithTimeout,
} from "./sarvam.client.js";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface JsonSchemaFormat {
  name: string;
  strict?: boolean;
  schema: Record<string, unknown>;
}

export interface StructuredCompletionResult<T> {
  data: T;
  model: string;
  latencyMs: number;
  usage?: Record<string, unknown>;
}

/**
 * Extracts JSON text cleanly even if a model wraps JSON in markdown fences.
 */
export function extractJsonFromText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * Calls Sarvam 105B via verified `POST /v2/chat/completions` endpoint with
 * structured JSON output and strict Zod validation.
 */
export async function callSarvamStructured<T>(params: {
  messages: ChatMessage[];
  schema: ZodType<T, ZodTypeDef, unknown>;
  jsonSchema?: JsonSchemaFormat;
  temperature?: number;
  maxTokens?: number;
  model?: string;
}): Promise<StructuredCompletionResult<T>> {
  const apiKey = requireSarvamApiKey();
  const model = params.model ?? env.SARVAM_CHAT_MODEL;
  const startedAt = Date.now();

  const body: Record<string, unknown> = {
    model,
    messages: params.messages,
    temperature: params.temperature ?? 0.2,
    max_tokens: params.maxTokens ?? 4096,
    response_format: params.jsonSchema
      ? {
          type: "json_schema",
          json_schema: {
            name: params.jsonSchema.name,
            strict: params.jsonSchema.strict ?? true,
            schema: params.jsonSchema.schema,
          },
        }
      : { type: "json_object" },
  };

  const response = await sarvamFetchWithTimeout(
    buildSarvamUrl("/v2/chat/completions"),
    {
      method: "POST",
      headers: getSarvamHeaders(apiKey, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify(body),
    },
    120_000,
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new SarvamApiError(
      `Sarvam LLM request failed (${response.status}): ${errText.slice(0, 300)}`,
      {
        statusCode: response.status,
        code: "SARVAM_LLM_FAILED",
        retryable: response.status === 429 || response.status >= 500,
      },
    );
  }

  const payload = (await response.json()) as {
    model?: string;
    usage?: Record<string, unknown>;
    choices?: Array<{ message?: { content?: string } }>;
  };

  const rawContent = payload.choices?.[0]?.message?.content;
  if (!rawContent || typeof rawContent !== "string") {
    throw new SarvamApiError("Sarvam LLM returned an empty message content.", {
      code: "SARVAM_LLM_EMPTY",
      retryable: true,
    });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(extractJsonFromText(rawContent));
  } catch {
    throw new SarvamApiError("Sarvam LLM returned malformed JSON.", {
      code: "SARVAM_LLM_INVALID_JSON",
      retryable: true,
    });
  }

  const validated = params.schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new SarvamApiError(
      `Sarvam LLM JSON failed schema validation: ${validated.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
      {
        code: "SARVAM_LLM_SCHEMA_MISMATCH",
        retryable: true,
      },
    );
  }

  return {
    data: validated.data,
    model: payload.model ?? model,
    latencyMs: Date.now() - startedAt,
    usage: payload.usage,
  };
}
