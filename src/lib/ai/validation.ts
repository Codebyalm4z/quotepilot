import { createHash } from "node:crypto";
import type { IndustryType } from "@/types/domain";
import { INDUSTRY_CATEGORIES } from "@/types/domain";
import type {
  EnquirySource,
  ExtractedEnquiryData,
  ExtractedEnquiryItem,
} from "./types";

export const MAX_ENQUIRY_MESSAGE_LENGTH = 5000;
export const MIN_ENQUIRY_MESSAGE_LENGTH = 5;

const VALID_INDUSTRIES: IndustryType[] = [
  "fashion",
  "industrial",
  "textile",
  "electronics",
  "general",
];

const VALID_SOURCES: EnquirySource[] = ["whatsapp", "email", "manual"];

export function computeSubmissionHash(
  businessId: string,
  message: string
): string {
  const normalized = message.trim().toLowerCase().replace(/\s+/g, " ");
  return createHash("sha256")
    .update(`${businessId}:${normalized}`)
    .digest("hex");
}

export function validateEnquiryInput(input: {
  original_message?: unknown;
  source?: unknown;
  customer_id?: unknown;
}): {
  error: string | null;
  data: {
    original_message: string;
    source: EnquirySource;
    customer_id: string | null;
  } | null;
} {
  if (typeof input.original_message !== "string") {
    return { error: "Enquiry message is required.", data: null };
  }
  const msg = input.original_message.trim();
  if (msg.length < MIN_ENQUIRY_MESSAGE_LENGTH) {
    return {
      error: `Enquiry message must be at least ${MIN_ENQUIRY_MESSAGE_LENGTH} characters.`,
      data: null,
    };
  }
  if (msg.length > MAX_ENQUIRY_MESSAGE_LENGTH) {
    return {
      error: `Enquiry message must be ${MAX_ENQUIRY_MESSAGE_LENGTH} characters or fewer.`,
      data: null,
    };
  }

  const rawSource = typeof input.source === "string" ? input.source : "manual";
  const source: EnquirySource = VALID_SOURCES.includes(rawSource as EnquirySource)
    ? (rawSource as EnquirySource)
    : "manual";

  const customerId =
    typeof input.customer_id === "string" && input.customer_id.trim()
      ? input.customer_id.trim()
      : null;

  return {
    error: null,
    data: { original_message: msg, source, customer_id: customerId },
  };
}

function cleanString(value: unknown, maxLen = 200): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function cleanPositiveInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const n = Math.floor(value);
    return n > 0 && n <= 1_000_000 ? n : null;
  }
  if (typeof value === "string") {
    const parsed = Number(value.replace(/,/g, "").trim());
    if (Number.isFinite(parsed)) {
      const n = Math.floor(parsed);
      return n > 0 && n <= 1_000_000 ? n : null;
    }
  }
  return null;
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

/**
 * Strictly validates and sanitizes raw AI JSON output into ExtractedEnquiryData.
 * Discards unexpected fields (e.g. any hallucinated price, discount, stock, or GST).
 */
export function parseAndValidateExtractionJson(
  rawText: string,
  redactionApplied: boolean
): { error: string | null; data: ExtractedEnquiryData | null } {
  if (!rawText || typeof rawText !== "string") {
    return { error: "AI returned an empty response.", data: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonCodeFences(rawText));
  } catch {
    return {
      error: "AI response was not valid JSON. Please retry or review manually.",
      data: null,
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { error: "AI response must be a JSON object.", data: null };
  }

  const obj = parsed as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items) ? obj.items : [];

  const items: ExtractedEnquiryItem[] = [];
  for (let i = 0; i < Math.min(rawItems.length, 50); i++) {
    const row = rawItems[i];
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const rec = row as Record<string, unknown>;

    const productName = cleanString(rec.product_name, 160);
    if (!productName) continue;

    const rawIndustry =
      typeof rec.industry === "string" ? rec.industry.toLowerCase().trim() : "";
    const industry: IndustryType | null = VALID_INDUSTRIES.includes(
      rawIndustry as IndustryType
    )
      ? (rawIndustry as IndustryType)
      : null;

    let category = cleanString(rec.category, 80);
    if (
      industry === "fashion" &&
      category &&
      !INDUSTRY_CATEGORIES.fashion.some(
        (allowed) => allowed.toLowerCase() === category!.toLowerCase()
      )
    ) {
      // Strictly enforce MVP fashion categories (Kurtis, Shirts, Shoes only)
      category = null;
    }

    const rawSizes = Array.isArray(rec.sizes) ? rec.sizes : [];
    const sizes = rawSizes
      .map((s) => cleanString(s, 30))
      .filter((s): s is string => Boolean(s))
      .slice(0, 20);

    items.push({
      id: `item-${i + 1}`,
      product_name: productName,
      category,
      industry,
      quantity: cleanPositiveInt(rec.quantity),
      unit: cleanString(rec.unit, 40),
      sizes,
      colour: cleanString(rec.colour, 60),
      material: cleanString(rec.material, 80),
      brand: cleanString(rec.brand, 80),
      model: cleanString(rec.model, 80),
      grade: cleanString(rec.grade, 60),
      dimensions: cleanString(rec.dimensions, 120),
      specifications: cleanString(rec.specifications, 300),
      source: "ai",
    });
  }

  return {
    error: null,
    data: {
      items,
      delivery_location: cleanString(obj.delivery_location, 160),
      delivery_requirements: cleanString(obj.delivery_requirements, 300),
      additional_instructions: cleanString(obj.additional_instructions, 500),
      redaction_applied: redactionApplied,
    },
  };
}
