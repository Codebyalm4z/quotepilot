import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProductRecord } from "@/types/domain";
import type { BusinessRecord } from "@/lib/auth/workspace";
import { extractEnquiryRequirements } from "./extraction";
import { matchExtractedItemsToCatalogue } from "./matching";
import { computeSubmissionHash, validateEnquiryInput } from "./validation";
import type {
  EnquiryRecord,
  EnquiryStatus,
  ExtractedEnquiryData,
  MatchedEnquiryItem,
} from "./types";

export interface ServiceResult<T> {
  data: T | null;
  error: string | null;
  statusCode?: number;
}

const DUPLICATE_WINDOW_MS = 2 * 60_000;

export async function createAndProcessEnquiry(
  supabase: SupabaseClient,
  business: BusinessRecord,
  userId: string,
  rawInput: {
    original_message?: unknown;
    source?: unknown;
    customer_id?: unknown;
  }
): Promise<ServiceResult<EnquiryRecord>> {
  const validated = validateEnquiryInput(rawInput);
  if (validated.error || !validated.data) {
    return {
      data: null,
      error: validated.error ?? "Invalid enquiry input.",
      statusCode: 400,
    };
  }

  const { original_message, source, customer_id } = validated.data;

  // Validate optional customer belongs to this business
  if (customer_id) {
    const { data: cust } = await supabase
      .from("customers")
      .select("id")
      .eq("id", customer_id)
      .eq("business_id", business.id)
      .maybeSingle();
    if (!cust) {
      return {
        data: null,
        error: "Selected customer not found in this business.",
        statusCode: 400,
      };
    }
  }

  // Duplicate submission protection within recent window
  const submissionHash = computeSubmissionHash(business.id, original_message);
  const cutoffIso = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
  const { data: recentDup } = await supabase
    .from("enquiries")
    .select("id, processing_status")
    .eq("business_id", business.id)
    .eq("submission_hash", submissionHash)
    .gte("created_at", cutoffIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recentDup) {
    const existingRes = await getEnquiryById(supabase, business.id, recentDup.id);
    if (existingRes.data) {
      return {
        data: existingRes.data,
        error: null,
        statusCode: 200,
      };
    }
  }

  // Insert enquiry record in 'processing' status
  const { data: inserted, error: insertErr } = await supabase
    .from("enquiries")
    .insert({
      business_id: business.id,
      customer_id,
      source,
      original_message,
      processing_status: "processing",
      submission_hash: submissionHash,
      created_by: userId,
    })
    .select("id")
    .single();

  if (insertErr || !inserted) {
    return {
      data: null,
      error: insertErr?.message ?? "Failed to create enquiry record.",
      statusCode: 500,
    };
  }

  // Extract structured requirements via Gemini (server-side, PII redacted)
  const extraction = await extractEnquiryRequirements(original_message);
  if (extraction.error || !extraction.data) {
    await supabase
      .from("enquiries")
      .update({
        processing_status: "failed",
        error_message: extraction.error ?? "AI extraction failed.",
        ai_model: extraction.model,
      })
      .eq("id", inserted.id)
      .eq("business_id", business.id);

    const failedRes = await getEnquiryById(supabase, business.id, inserted.id);
    return {
      data: failedRes.data,
      error: extraction.error ?? "AI extraction failed.",
      statusCode: extraction.statusCode ?? 502,
    };
  }

  // Fetch authenticated business's active catalogue for deterministic local matching
  const { data: catalogueRows } = await supabase
    .from("products")
    .select(
      `
      *,
      variants:product_variants(*),
      pricing_tiers:product_pricing_tiers(*)
    `
    )
    .eq("business_id", business.id)
    .eq("status", "active")
    .limit(500);

  const catalogue = (catalogueRows as ProductRecord[]) ?? [];
  const { matchedProducts, missingInformation, suggestedStatus } =
    matchExtractedItemsToCatalogue({
      extracted: extraction.data,
      catalogue,
      businessState: business.state,
    });

  await supabase
    .from("enquiries")
    .update({
      extracted_data: extraction.data,
      matched_products: matchedProducts,
      missing_information: missingInformation,
      processing_status: suggestedStatus,
      error_message: null,
      ai_model: extraction.model,
    })
    .eq("id", inserted.id)
    .eq("business_id", business.id);

  return getEnquiryById(supabase, business.id, inserted.id);
}

export async function getEnquiries(
  supabase: SupabaseClient,
  businessId: string,
  params: {
    search?: string;
    status?: "all" | EnquiryStatus;
    page?: number;
    pageSize?: number;
  } = {}
): Promise<ServiceResult<{ items: EnquiryRecord[]; totalCount: number }>> {
  const { search = "", status = "all", page = 1, pageSize = 10 } = params;

  let query = supabase
    .from("enquiries")
    .select(
      `
      *,
      customer:customers(id, customer_code, company_name, first_name, last_name, phone, billing_state, shipping_state, shipping_same_as_billing, customer_discount_percentage),
      quotation:quotations(id, quotation_number, status)
    `,
      { count: "exact" }
    )
    .eq("business_id", businessId)
    .order("created_at", { ascending: false });

  if (status !== "all") {
    query = query.eq("processing_status", status);
  }
  if (search.trim()) {
    const term = search.trim();
    query = query.ilike("original_message", `%${term}%`);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data, count, error } = await query.range(from, to);

  if (error) {
    return { data: null, error: error.message, statusCode: 400 };
  }

  return {
    data: {
      items: (data as EnquiryRecord[]) ?? [],
      totalCount: count ?? 0,
    },
    error: null,
  };
}

export async function getEnquiryById(
  supabase: SupabaseClient,
  businessId: string,
  enquiryId: string
): Promise<ServiceResult<EnquiryRecord>> {
  const { data, error } = await supabase
    .from("enquiries")
    .select(
      `
      *,
      customer:customers(id, customer_code, company_name, first_name, last_name, phone, billing_state, shipping_state, shipping_same_as_billing, customer_discount_percentage),
      quotation:quotations(id, quotation_number, status)
    `
    )
    .eq("id", enquiryId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message, statusCode: 400 };
  }
  if (!data) {
    return { data: null, error: "Enquiry not found.", statusCode: 404 };
  }

  return { data: data as EnquiryRecord, error: null };
}

export async function updateEnquiryReview(
  supabase: SupabaseClient,
  business: BusinessRecord,
  enquiryId: string,
  input: {
    customer_id?: string | null;
    extracted_data?: ExtractedEnquiryData;
    matched_products?: MatchedEnquiryItem[];
    rematch?: boolean;
  }
): Promise<ServiceResult<EnquiryRecord>> {
  const existingRes = await getEnquiryById(supabase, business.id, enquiryId);
  if (existingRes.error || !existingRes.data) {
    return existingRes;
  }
  const existing = existingRes.data;
  if (existing.processing_status === "converted") {
    return {
      data: null,
      error: "Converted enquiries cannot be modified.",
      statusCode: 400,
    };
  }

  const updatePayload: Record<string, unknown> = {};

  if (input.customer_id !== undefined) {
    if (input.customer_id) {
      const { data: cust } = await supabase
        .from("customers")
        .select("id")
        .eq("id", input.customer_id)
        .eq("business_id", business.id)
        .maybeSingle();
      if (!cust) {
        return {
          data: null,
          error: "Selected customer not found in this business.",
          statusCode: 400,
        };
      }
    }
    updatePayload.customer_id = input.customer_id || null;
  }

  const nextExtracted = input.extracted_data ?? existing.extracted_data;
  if (input.extracted_data) {
    updatePayload.extracted_data = {
      ...nextExtracted,
      items: nextExtracted.items.map((item) => ({
        ...item,
        source: "user_edited" as const,
      })),
    };
  }

  if (input.rematch) {
    const { data: catalogueRows } = await supabase
      .from("products")
      .select(
        `
        *,
        variants:product_variants(*),
        pricing_tiers:product_pricing_tiers(*)
      `
      )
      .eq("business_id", business.id)
      .eq("status", "active")
      .limit(500);

    const { matchedProducts, missingInformation, suggestedStatus } =
      matchExtractedItemsToCatalogue({
        extracted: nextExtracted,
        catalogue: (catalogueRows as ProductRecord[]) ?? [],
        businessState: business.state,
      });

    updatePayload.matched_products = matchedProducts;
    updatePayload.missing_information = missingInformation;
    updatePayload.processing_status = suggestedStatus;
    updatePayload.error_message = null;
  } else if (input.matched_products) {
    updatePayload.matched_products = input.matched_products;
    const allHaveProduct =
      input.matched_products.length > 0 &&
      input.matched_products.every(
        (m) => Boolean(m.selected_product_id) && (m.quantity ?? 0) > 0
      );
    updatePayload.processing_status = allHaveProduct
      ? "ready_for_review"
      : "needs_information";
  }

  const { error: updErr } = await supabase
    .from("enquiries")
    .update(updatePayload)
    .eq("id", enquiryId)
    .eq("business_id", business.id);

  if (updErr) {
    return { data: null, error: updErr.message, statusCode: 400 };
  }

  return getEnquiryById(supabase, business.id, enquiryId);
}

export async function deleteEnquiry(
  supabase: SupabaseClient,
  businessId: string,
  enquiryId: string
): Promise<ServiceResult<boolean>> {
  const { data: existing } = await supabase
    .from("enquiries")
    .select("id, processing_status")
    .eq("id", enquiryId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (!existing) {
    return { data: null, error: "Enquiry not found.", statusCode: 404 };
  }
  if (existing.processing_status === "converted") {
    return {
      data: null,
      error: "Converted enquiries linked to a quotation cannot be deleted.",
      statusCode: 400,
    };
  }

  const { error } = await supabase
    .from("enquiries")
    .delete()
    .eq("id", enquiryId)
    .eq("business_id", businessId);

  if (error) {
    return { data: null, error: error.message, statusCode: 400 };
  }

  return { data: true, error: null };
}
