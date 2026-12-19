import { redactSensitiveInfo } from "./privacy";
import {
  buildEnquiryUserPrompt,
  ENQUIRY_EXTRACTION_SYSTEM_PROMPT,
} from "./prompts";
import { callGeminiGenerateContent } from "./gemini";
import { parseAndValidateExtractionJson } from "./validation";
import type { ExtractedEnquiryData } from "./types";

export interface ExtractionResult {
  data: ExtractedEnquiryData | null;
  model: string;
  error: string | null;
  statusCode?: number;
}

/**
 * Redacts PII, calls Gemini server-side with hardened prompt instructions,
 * and strictly validates the returned JSON structure.
 */
export async function extractEnquiryRequirements(
  originalMessage: string
): Promise<ExtractionResult> {
  const { redactedText, redactionApplied } = redactSensitiveInfo(originalMessage);
  const userPrompt = buildEnquiryUserPrompt(redactedText);

  const geminiRes = await callGeminiGenerateContent({
    systemPrompt: ENQUIRY_EXTRACTION_SYSTEM_PROMPT,
    userPrompt,
  });

  if (geminiRes.error || !geminiRes.text) {
    return {
      data: null,
      model: geminiRes.model,
      error: geminiRes.error ?? "AI extraction failed.",
      statusCode: geminiRes.statusCode,
    };
  }

  const validated = parseAndValidateExtractionJson(
    geminiRes.text,
    redactionApplied
  );
  if (validated.error || !validated.data) {
    return {
      data: null,
      model: geminiRes.model,
      error: validated.error ?? "Invalid AI response.",
      statusCode: 502,
    };
  }

  return {
    data: validated.data,
    model: geminiRes.model,
    error: null,
  };
}
