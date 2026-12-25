import type { TTSRequestInput, TTSResponseDTO } from "@axiara/shared";
import {
  SarvamApiError,
  buildSarvamUrl,
  getSarvamHeaders,
  requireSarvamApiKey,
  sarvamFetchWithTimeout,
} from "./sarvam.client.js";

const DEFAULT_TTS_MODEL = "bulbul:v3";
const DEFAULT_SPEAKER = "shubh";

export function buildBulbulTtsPayload(input: TTSRequestInput) {
  return {
    text: input.text.slice(0, 2500),
    language_code: input.languageCode ?? "en-IN",
    model: DEFAULT_TTS_MODEL,
    speaker: input.speaker?.trim() || DEFAULT_SPEAKER,
  };
}

/**
 * Optional Sarvam Bulbul Text-to-Speech integration (`POST /text-to-speech`).
 * Returns base64-encoded WAV audio from the verified REST API response `audios[]`.
 */
export async function synthesizeSpeechWithBulbul(
  input: TTSRequestInput,
): Promise<TTSResponseDTO> {
  const apiKey = requireSarvamApiKey();
  const payload = buildBulbulTtsPayload(input);

  const response = await sarvamFetchWithTimeout(
    buildSarvamUrl("/text-to-speech"),
    {
      method: "POST",
      headers: getSarvamHeaders(apiKey, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify(payload),
    },
    45_000,
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new SarvamApiError(
      `Sarvam Bulbul TTS request failed (${response.status}): ${errText.slice(0, 300)}`,
      {
        statusCode: response.status,
        code: "SARVAM_TTS_FAILED",
        retryable: response.status === 429 || response.status >= 500,
      },
    );
  }

  const json = (await response.json()) as {
    request_id?: string;
    audios?: string[];
  };

  const audioBase64 = json.audios?.[0];
  if (!audioBase64) {
    throw new SarvamApiError(
      "Sarvam Bulbul TTS did not return audio output.",
      { code: "SARVAM_TTS_EMPTY", retryable: true },
    );
  }

  return {
    audioBase64,
    mimeType: "audio/wav",
    model: payload.model,
    speaker: payload.speaker,
    languageCode: payload.language_code,
    requestId: json.request_id,
  };
}
