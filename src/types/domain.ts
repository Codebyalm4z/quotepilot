export type IndustryType =
  | "fashion"
  | "industrial"
  | "textile"
  | "electronics"
  | "general";

export type FashionCategory = "Kurtis" | "Shirts" | "Shoes";
export type IndustrialCategory = "Steel" | "Pipes" | "Valves" | "Fittings";

export type ProductStatus = "active" | "inactive";

export type CustomerType = "individual" | "business";
export type CustomerStatus = "active" | "inactive";
export type PaymentTerms =
  | "advance"
  | "7_days"
  | "15_days"
  | "30_days"
  | "custom";

export const PAYMENT_TERMS_LABELS: Record<PaymentTerms, string> = {
  advance: "Advance Payment",
  "7_days": "Net 7 Days",
  "15_days": "Net 15 Days",
  "30_days": "Net 30 Days",
  custom: "Custom Days",
};

export interface CustomerRecord {
  id: string;
  business_id: string;
  customer_type: CustomerType;
  customer_code: string;
  company_name: string | null;
  contact_person: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string;
  alternate_phone: string | null;
  gstin: string | null;
  pan_number: string | null;
  billing_address_line_1: string | null;
  billing_address_line_2: string | null;
  billing_city: string | null;
  billing_state: string | null;
  billing_pincode: string | null;
  billing_country: string;
  shipping_address_line_1: string | null;
  shipping_address_line_2: string | null;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_pincode: string | null;
  shipping_country: string;
  shipping_same_as_billing: boolean;
  customer_discount_percentage: number;
  payment_terms: PaymentTerms;
  custom_payment_days: number | null;
  notes: string | null;
  status: CustomerStatus;
  created_at: string;
  updated_at: string;
}

export interface CustomerActivityRecord {
  id: string;
  business_id: string;
  customer_id: string;
  activity_type: string;
  description: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type QuotationStatus =
  | "Draft"
  | "Pending Approval"
  | "Approved"
  | "Sent"
  | "Accepted"
  | "Rejected"
  | "Expired";

export type OrderStatus =
  | "Pending"
  | "Confirmed"
  | "Processing"
  | "Completed"
  | "Cancelled";

export const INDUSTRY_CATEGORIES: Record<IndustryType, string[]> = {
  fashion: ["Kurtis", "Shirts", "Shoes"],
  industrial: ["Steel", "Pipes", "Valves", "Fittings"],
  textile: ["Cotton", "Silk", "Polyester", "Blended", "Linen"],
  electronics: ["Components", "Cables", "Switchgear", "Lighting", "Accessories"],
  general: ["General Merchandise", "Packaging", "Hardware", "Supplies"],
};

export const INDUSTRY_LABELS: Record<IndustryType, string> = {
  fashion: "Fashion Wholesale",
  industrial: "Industrial Wholesale",
  textile: "Textile Wholesale",
  electronics: "Electronics Wholesale",
  general: "General Wholesale",
};

export const PRODUCT_UNITS = [
  "piece",
  "pair",
  "set",
  "box",
  "meter",
  "kg",
  "ton",
  "roll",
  "unit",
] as const;

export interface ProductImageItem {
  url: string;
  path: string;
  name: string;
}

export interface ProductVariantRecord {
  id: string;
  business_id: string;
  product_id: string;
  sku: string;
  variant_name: string;
  size: string | null;
  colour: string | null;
  design: string | null;
  attributes: Record<string, string>;
  wholesale_price: number;
  stock_quantity: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductPricingTierRecord {
  id: string;
  business_id: string;
  product_id: string;
  variant_id: string | null;
  min_qty: number;
  max_qty: number | null;
  unit_price: number;
  created_at: string;
  updated_at: string;
}

export interface ProductRecord {
  id: string;
  business_id: string;
  name: string;
  sku: string;
  industry: IndustryType;
  category: string;
  brand: string | null;
  description: string | null;
  unit: string;
  moq: number;
  base_wholesale_price: number;
  stock_quantity: number;
  gst_rate: number;
  hsn_code: string | null;
  attributes: Record<string, string>;
  images: ProductImageItem[];
  status: ProductStatus;
  created_at: string;
  updated_at: string;
  variants?: ProductVariantRecord[];
  pricing_tiers?: ProductPricingTierRecord[];
}
