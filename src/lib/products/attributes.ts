import { IndustryType } from "@/types/domain";

export interface AttributeFieldDefinition {
  key: string;
  label: string;
  placeholder: string;
}

export const INDUSTRY_ATTRIBUTE_FIELDS: Record<
  IndustryType,
  AttributeFieldDefinition[]
> = {
  fashion: [
    { key: "design", label: "Design / Pattern", placeholder: "e.g. Solid, Printed, Embroidered" },
    { key: "material", label: "Material", placeholder: "e.g. 100% Cotton, Rayon" },
    { key: "size", label: "Default Size", placeholder: "e.g. M, L, XL, 40-44" },
    { key: "colour", label: "Default Colour", placeholder: "e.g. Black, Indigo, White" },
  ],
  industrial: [
    { key: "material", label: "Material", placeholder: "e.g. Stainless Steel, Carbon Steel" },
    { key: "grade", label: "Grade", placeholder: "e.g. SS304, IS2062, ASTM A106" },
    { key: "diameter", label: "Diameter", placeholder: "e.g. 50mm, 2 inch" },
    { key: "dimensions", label: "Dimensions", placeholder: "e.g. 6m length x 3mm wall" },
    { key: "specifications", label: "Specifications", placeholder: "e.g. Pressure rating PN16" },
  ],
  textile: [
    { key: "fabric_type", label: "Fabric Type", placeholder: "e.g. Twill, Poplin, Satin" },
    { key: "material", label: "Material", placeholder: "e.g. Combed Cotton, Polyester" },
    { key: "width", label: "Width", placeholder: "e.g. 44 inches, 58 inches" },
    { key: "colour", label: "Colour", placeholder: "e.g. Ivory, Navy, Dyed" },
  ],
  electronics: [
    { key: "model", label: "Model Number", placeholder: "e.g. QP-MCB-32A" },
    { key: "specifications", label: "Technical Specifications", placeholder: "e.g. 240V AC, 32A, IP65" },
  ],
  general: [],
};

/**
 * Merges parent product attributes with selected variant overrides for quotation/order snapshots.
 * Parent attributes (e.g. material, grade, specs) are preserved unless overridden by the variant.
 * Selected variant size, colour, and design always override the parent product defaults.
 */
export function buildItemSpecificationsSnapshot(
  productAttributes?: Record<string, string> | null,
  variant?: {
    size?: string | null;
    colour?: string | null;
    design?: string | null;
    attributes?: Record<string, string> | null;
  } | null
): Record<string, string> {
  const merged: Record<string, string> = {};

  if (productAttributes) {
    for (const [key, value] of Object.entries(productAttributes)) {
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        merged[key] = String(value).trim();
      }
    }
  }

  if (!variant) {
    return merged;
  }

  if (variant.attributes) {
    for (const [key, value] of Object.entries(variant.attributes)) {
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        merged[key] = String(value).trim();
      }
    }
  }

  if (variant.size?.trim()) {
    merged.size = variant.size.trim();
  }
  if (variant.colour?.trim()) {
    merged.colour = variant.colour.trim();
  }
  if (variant.design?.trim()) {
    merged.design = variant.design.trim();
  }

  return merged;
}
