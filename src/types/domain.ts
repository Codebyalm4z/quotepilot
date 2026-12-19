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

export type QuotationDbStatus =
  | "draft"
  | "sent"
  | "accepted"
  | "rejected"
  | "expired";

export type TaxMode = "cgst_sgst" | "igst";

export const QUOTATION_STATUS_LABELS: Record<QuotationDbStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  accepted: "Accepted",
  rejected: "Rejected",
  expired: "Expired",
};

export interface CustomerSnapshot {
  id: string;
  customer_code: string;
  customer_type: CustomerType;
  display_name: string;
  company_name: string | null;
  contact_person: string | null;
  phone: string;
  email: string | null;
  gstin: string | null;
  billing_address: string;
  shipping_address: string;
  billing_state: string | null;
  shipping_state: string | null;
  customer_discount_percentage: number;
  payment_terms_label: string;
}

export interface BusinessSnapshot {
  id: string;
  name: string;
  gstin: string | null;
  phone: string | null;
  email: string | null;
  address: string;
  state: string | null;
  logo_url: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
}

export interface QuotationItemRecord {
  id: string;
  business_id: string;
  quotation_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name_snapshot: string;
  sku_snapshot: string;
  variant_description_snapshot: string | null;
  unit_snapshot: string;
  quantity: number;
  unit_price: number;
  original_unit_price: number;
  is_price_overridden: boolean;
  item_discount_percentage: number;
  item_discount_amount: number;
  taxable_amount: number;
  gst_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_amount: number;
  specifications_snapshot: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export interface QuotationStatusHistoryRecord {
  id: string;
  business_id: string;
  quotation_id: string;
  from_status: string | null;
  to_status: QuotationDbStatus;
  note: string | null;
  changed_by: string | null;
  created_at: string;
}

export interface QuotationRecord {
  id: string;
  business_id: string;
  customer_id: string;
  quotation_number: string;
  quotation_date: string;
  valid_until: string;
  status: QuotationDbStatus;
  tax_mode: TaxMode;
  customer_snapshot: CustomerSnapshot;
  business_snapshot: BusinessSnapshot;
  subtotal: number;
  item_discount_total: number;
  customer_discount_percentage: number;
  customer_discount_amount: number;
  additional_discount: number;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_tax: number;
  shipping_charges: number;
  adjustment_amount: number;
  grand_total: number;
  notes: string | null;
  terms_and_conditions: string | null;
  payment_terms_snapshot: string | null;
  place_of_supply: string | null;
  created_at: string;
  updated_at: string;
  items?: QuotationItemRecord[];
  status_history?: QuotationStatusHistoryRecord[];
}

export type OrderDbStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "dispatched"
  | "delivered"
  | "cancelled";

export type OrderPriority = "normal" | "high" | "urgent";

export const ORDER_STATUS_LABELS: Record<OrderDbStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  dispatched: "Dispatched",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const ORDER_PRIORITY_LABELS: Record<OrderPriority, string> = {
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export interface OrderItemRecord {
  id: string;
  business_id: string;
  order_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name_snapshot: string;
  product_sku_snapshot: string;
  variant_snapshot: string | null;
  unit_snapshot: string;
  specifications_snapshot: Record<string, string>;
  quantity: number;
  original_unit_price: number;
  unit_price: number;
  is_price_overridden: boolean;
  item_discount_percent: number;
  item_discount_amount: number;
  gst_rate: number;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  line_total: number;
  created_at: string;
  updated_at: string;
}

export interface OrderStatusHistoryRecord {
  id: string;
  business_id: string;
  order_id: string;
  from_status: string | null;
  to_status: OrderDbStatus;
  note: string | null;
  changed_by: string | null;
  created_at: string;
}

export interface OrderRecord {
  id: string;
  business_id: string;
  customer_id: string;
  quotation_id: string | null;
  order_number: string;
  order_date: string;
  expected_delivery_date: string | null;
  actual_delivery_date: string | null;
  status: OrderDbStatus;
  priority: OrderPriority;
  customer_snapshot: CustomerSnapshot;
  business_snapshot: BusinessSnapshot;
  subtotal: number;
  item_discount_total: number;
  customer_discount_percentage: number;
  customer_discount_total: number;
  additional_discount_total: number;
  shipping_charges: number;
  adjustment_amount: number;
  taxable_amount: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  total_tax: number;
  grand_total: number;
  tax_mode: TaxMode;
  place_of_supply: string | null;
  payment_terms_snapshot: string | null;
  notes: string | null;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
  items?: OrderItemRecord[];
  status_history?: OrderStatusHistoryRecord[];
  quotation?: { quotation_number: string } | null;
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
