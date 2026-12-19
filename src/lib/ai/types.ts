import type { IndustryType } from "@/types/domain";

export type EnquirySource = "whatsapp" | "email" | "manual";

export type EnquiryStatus =
  | "received"
  | "processing"
  | "needs_information"
  | "ready_for_review"
  | "converted"
  | "failed";

export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = {
  received: "Received",
  processing: "Processing",
  needs_information: "Needs Information",
  ready_for_review: "Ready for Review",
  converted: "Converted",
  failed: "Failed",
};

export type MatchConfidence = "exact" | "possible" | "unmatched";

export interface ExtractedEnquiryItem {
  id: string;
  product_name: string;
  category: string | null;
  industry: IndustryType | null;
  quantity: number | null;
  unit: string | null;
  sizes: string[];
  colour: string | null;
  material: string | null;
  brand: string | null;
  model: string | null;
  grade: string | null;
  dimensions: string | null;
  specifications: string | null;
  source: "ai" | "user_edited";
}

export interface ExtractedEnquiryData {
  items: ExtractedEnquiryItem[];
  delivery_location: string | null;
  delivery_requirements: string | null;
  additional_instructions: string | null;
  redaction_applied: boolean;
}

export interface CatalogueMatchCandidate {
  product_id: string;
  product_name: string;
  sku: string;
  category: string;
  industry: IndustryType;
  unit: string;
  moq: number;
  stock_quantity: number;
  gst_rate: number;
  base_wholesale_price: number;
  variant_id: string | null;
  variant_name: string | null;
  variant_sku: string | null;
  variant_price: number | null;
  variant_stock: number | null;
  resolved_unit_price: number | null;
  confidence: Exclude<MatchConfidence, "unmatched">;
  score: number;
  reason: string;
}

export interface MatchedEnquiryItem {
  extracted_item_id: string;
  product_name: string;
  quantity: number | null;
  match_status: MatchConfidence;
  selected_product_id: string | null;
  selected_variant_id: string | null;
  verified_unit_price: number | null;
  verified_moq: number | null;
  verified_stock: number | null;
  verified_gst_rate: number | null;
  verified_unit: string | null;
  moq_warning: string | null;
  pricing_warning: string | null;
  stock_warning: string | null;
  reason: string;
  candidates: CatalogueMatchCandidate[];
  user_selected: boolean;
}

export interface MissingInfoItem {
  field: string;
  item_id: string | null;
  item_label: string | null;
  message: string;
  severity: "required" | "recommended";
}

export interface EnquiryRecord {
  id: string;
  business_id: string;
  customer_id: string | null;
  quotation_id: string | null;
  source: EnquirySource;
  original_message: string;
  extracted_data: ExtractedEnquiryData;
  matched_products: MatchedEnquiryItem[];
  missing_information: MissingInfoItem[];
  processing_status: EnquiryStatus;
  error_message: string | null;
  ai_model: string | null;
  submission_hash: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  customer?: {
    id: string;
    customer_code: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
    phone: string;
    billing_state: string | null;
    shipping_state: string | null;
    shipping_same_as_billing: boolean;
    customer_discount_percentage: number;
  } | null;
  quotation?: {
    id: string;
    quotation_number: string;
    status: string;
  } | null;
}

export interface GeminiConfigStatus {
  configured: boolean;
  model: string;
}
