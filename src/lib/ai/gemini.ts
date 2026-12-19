import type { GeminiConfigStatus } from "./types";

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_TIMEOUT_MS = 20_000;

export function getGeminiConfigStatus(): GeminiConfigStatus {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return { configured, model };
}

export interface GeminiCallResult {
  text: string | null;
  model: string;
  error: string | null;
  statusCode?: number;
}

/**
 * Calls the official Google Gemini REST API from the server.
 * Never logs or exposes GEMINI_API_KEY.
 */
export async function callGeminiGenerateContent(params: {
  systemPrompt: string;
  userPrompt: string;
}): Promise<GeminiCallResult> {
  if (typeof window !== "undefined") {
    throw new Error("callGeminiGenerateContent must only run on the server.");
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  if (!apiKey) {
    return {
      text: null,
      model,
      error:
        "Gemini API is not configured. Add GEMINI_API_KEY (and optional GEMINI_MODEL) to .env.local and restart the server.",
      statusCode: 503,
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: params.systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: params.userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    });

    if (response.status === 429) {
      return {
        text: null,
        model,
        error:
          "Gemini API quota or rate limit exceeded (HTTP 429). Please wait and try again or review your Google AI Studio quota.",
        statusCode: 429,
      };
    }

    if (response.status === 404) {
      return {
        text: null,
        model,
        error: `Configured Gemini model "${model}" is unavailable (HTTP 404). Check eligible free-tier models in Google AI Studio and update GEMINI_MODEL.`,
        statusCode: 404,
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        text: null,
        model,
        error:
          "Gemini API key was rejected or lacks permission. Verify GEMINI_API_KEY in Google AI Studio.",
        statusCode: response.status,
      };
    }

    if (!response.ok) {
      return {
        text: null,
        model,
        error: `Gemini API request failed (HTTP ${response.status}). Please retry shortly.`,
        statusCode: response.status,
      };
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text =
      payload.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";

    if (!text) {
      return {
        text: null,
        model,
        error: "Gemini API returned an empty response.",
        statusCode: 502,
      };
    }

    return { text, model, error: null };
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      return {
        text: null,
        model,
        error: "Gemini API request timed out. Please retry.",
        statusCode: 504,
      };
    }
    return {
      text: null,
      model,
      error: "Unable to reach the Gemini API service. Please try again later.",
      statusCode: 502,
    };
  }
}
