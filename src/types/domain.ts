export type IndustryType =
  | "fashion"
  | "industrial"
  | "textile"
  | "electronics"
  | "general";

export type FashionCategory = "Kurtis" | "Shirts" | "Shoes";
export type IndustrialCategory = "Steel" | "Pipes" | "Valves" | "Fittings";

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
