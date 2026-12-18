export type IndustryType =
  | "fashion"
  | "industrial"
  | "textile"
  | "electronics"
  | "general";

export type FashionCategory = "Kurtis" | "Shirts" | "Shoes";
export type IndustrialCategory = "Steel" | "Pipes" | "Valves" | "Fittings";

export type ProductStatus = "active" | "inactive";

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
