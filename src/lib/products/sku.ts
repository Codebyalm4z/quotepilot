const COLOUR_ABBREVIATIONS: Record<string, string> = {
  BLACK: "BLK",
  WHITE: "WHT",
  BLUE: "BLU",
  NAVY: "NVY",
  "NAVY BLUE": "NVY",
  "ROYAL BLUE": "RBL",
  "SKY BLUE": "SKY",
  GREEN: "GRN",
  "DARK GREEN": "DGN",
  OLIVE: "OLV",
  RED: "RED",
  MAROON: "MRN",
  BURGUNDY: "BGD",
  PINK: "PNK",
  PURPLE: "PRP",
  VIOLET: "VLT",
  LAVENDER: "LAV",
  YELLOW: "YLW",
  MUSTARD: "MST",
  ORANGE: "ORG",
  BROWN: "BRN",
  TAN: "TAN",
  BEIGE: "BGE",
  CREAM: "CRM",
  IVORY: "IVR",
  GREY: "GRY",
  GRAY: "GRY",
  CHARCOAL: "CHR",
  SILVER: "SLV",
  GOLD: "GLD",
  GOLDEN: "GLD",
  TEAL: "TEL",
  TURQUOISE: "TRQ",
  MAGENTA: "MGT",
  CORAL: "CRL",
  PEACH: "PCH",
  INDIGO: "IND",
  KHAKI: "KHK",
  MULTI: "MLT",
  MULTICOLOUR: "MLT",
  MULTICOLOR: "MLT",
};

/**
 * Normalizes a string into an uppercase SKU-safe token.
 */
export function normalizeSkuToken(value: string, maxLength?: number): string {
  const cleaned = value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  if (!maxLength || cleaned.length <= maxLength) {
    return cleaned;
  }

  return cleaned.slice(0, maxLength).replace(/-+$/g, "");
}

/**
 * Converts a colour name into a compact uppercase SKU code.
 */
export function abbreviateColourToken(colour: string): string {
  const upper = colour.trim().toUpperCase().replace(/\s+/g, " ");
  if (!upper) return "";

  const mapped = COLOUR_ABBREVIATIONS[upper];
  if (mapped) return mapped;

  const compact = upper.replace(/[^A-Z0-9]/g, "");
  return compact.slice(0, 3);
}

export interface VariantSkuInput {
  parentSku: string;
  size?: string | null;
  colour?: string | null;
  design?: string | null;
  variantName?: string | null;
  existingSkus?: Iterable<string>;
}

/**
 * Generates a deterministic, uppercase, collision-safe variant SKU from the
 * parent product SKU and variant attributes.
 *
 * Examples:
 * - SHIRT-001 + size "M" + colour "Black" => SHIRT-001-M-BLK
 * - KURTI-025 + size "L" + colour "Red"   => KURTI-025-L-RED
 * - Collision with SHIRT-001-M-BLK        => SHIRT-001-M-BLK-2
 */
export function generateVariantSku(input: VariantSkuInput): string {
  const base = normalizeSkuToken(input.parentSku) || "VAR";
  const parts: string[] = [base];

  const sizeToken = input.size ? normalizeSkuToken(input.size, 8) : "";
  const colourToken = input.colour ? abbreviateColourToken(input.colour) : "";

  if (sizeToken) parts.push(sizeToken);
  if (colourToken) parts.push(colourToken);

  if (!sizeToken && !colourToken) {
    const designToken = input.design ? normalizeSkuToken(input.design, 8) : "";
    const nameToken = input.variantName
      ? normalizeSkuToken(input.variantName, 8)
      : "";
    if (designToken) {
      parts.push(designToken);
    } else if (nameToken) {
      parts.push(nameToken);
    }
  }

  const candidateBase = parts.join("-");
  const taken = new Set<string>();
  if (input.existingSkus) {
    for (const sku of input.existingSkus) {
      const normalized = sku.trim().toUpperCase();
      if (normalized) taken.add(normalized);
    }
  }

  // If no attribute tokens were added, start with -1, -2, ...
  if (parts.length === 1) {
    let seq = 1;
    while (taken.has(`${candidateBase}-${seq}`)) {
      seq++;
    }
    return `${candidateBase}-${seq}`;
  }

  if (!taken.has(candidateBase)) {
    return candidateBase;
  }

  let suffix = 2;
  while (taken.has(`${candidateBase}-${suffix}`)) {
    suffix++;
  }
  return `${candidateBase}-${suffix}`;
}
