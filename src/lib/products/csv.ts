import { INDUSTRY_CATEGORIES, IndustryType, ProductStatus } from "@/types/domain";

export const REQUIRED_CSV_COLUMNS = [
  "name",
  "sku",
  "category",
  "unit",
  "moq",
  "base_wholesale_price",
  "stock_quantity",
  "gst_rate",
  "status",
] as const;

export const OPTIONAL_CSV_COLUMNS = ["brand", "hsn_code", "description"] as const;

export interface ParsedCsvProductRow {
  rowNumber: number;
  name: string;
  sku: string;
  category: string;
  brand: string | null;
  unit: string;
  moq: number;
  base_wholesale_price: number;
  stock_quantity: number;
  gst_rate: number;
  hsn_code: string | null;
  description: string | null;
  status: ProductStatus;
  errors: string[];
}

export function generateProductCsvTemplate(industry: IndustryType): string {
  const sampleCategory = INDUSTRY_CATEGORIES[industry][0];
  const headers = [...REQUIRED_CSV_COLUMNS, ...OPTIONAL_CSV_COLUMNS].join(",");
  const sampleRow = [
    `"Sample ${sampleCategory} Item"`,
    `"SKU-${industry.toUpperCase()}-001"`,
    `"${sampleCategory}"`,
    `"piece"`,
    `10`,
    `450`,
    `200`,
    `18`,
    `"active"`,
    `"Sample Brand"`,
    `"6205"`,
    `"Wholesale bulk item"`,
  ].join(",");
  return `${headers}\n${sampleRow}\n`;
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      values.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

export function parseAndValidateProductCsv(
  csvText: string,
  industry: IndustryType
): {
  headerError: string | null;
  rows: ParsedCsvProductRow[];
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      headerError: "CSV must include a header row and at least one product row.",
      rows: [],
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const missingCols = REQUIRED_CSV_COLUMNS.filter((col) => !headers.includes(col));

  if (missingCols.length > 0) {
    return {
      headerError: `Missing required columns: ${missingCols.join(", ")}`,
      rows: [],
    };
  }

  const colIndex = new Map<string, number>();
  headers.forEach((h, idx) => colIndex.set(h, idx));

  const allowedFashionCats = INDUSTRY_CATEGORIES.fashion;
  const seenSkus = new Set<string>();
  const rows: ParsedCsvProductRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const get = (col: string) => {
      const idx = colIndex.get(col);
      return idx !== undefined ? (cells[idx] ?? "").trim() : "";
    };

    const errors: string[] = [];
    const name = get("name");
    const sku = get("sku");
    const category = get("category");
    const unit = get("unit") || "piece";
    const moq = Number(get("moq"));
    const price = Number(get("base_wholesale_price"));
    const stock = Number(get("stock_quantity"));
    const gst = Number(get("gst_rate") || "18");
    const statusRaw = (get("status") || "active").toLowerCase();

    if (!name) errors.push("Name is required");
    if (!sku) errors.push("SKU is required");
    if (sku && seenSkus.has(sku.toLowerCase())) {
      errors.push("Duplicate SKU in CSV");
    }
    if (sku) seenSkus.add(sku.toLowerCase());

    if (!category) {
      errors.push("Category is required");
    } else if (industry === "fashion" && !allowedFashionCats.includes(category)) {
      errors.push(
        `Fashion category must be one of: ${allowedFashionCats.join(", ")}`
      );
    }

    if (!Number.isInteger(moq) || moq < 1) {
      errors.push("MOQ must be an integer >= 1");
    }
    if (!Number.isFinite(price) || price < 0) {
      errors.push("Base wholesale price must be >= 0");
    }
    if (!Number.isInteger(stock) || stock < 0) {
      errors.push("Stock quantity must be an integer >= 0");
    }
    if (!Number.isFinite(gst) || gst < 0 || gst > 100) {
      errors.push("GST rate must be between 0 and 100");
    }
    if (statusRaw !== "active" && statusRaw !== "inactive") {
      errors.push("Status must be 'active' or 'inactive'");
    }

    rows.push({
      rowNumber: i + 1,
      name,
      sku,
      category,
      brand: get("brand") || null,
      unit,
      moq: Number.isFinite(moq) ? moq : 1,
      base_wholesale_price: Number.isFinite(price) ? price : 0,
      stock_quantity: Number.isFinite(stock) ? stock : 0,
      gst_rate: Number.isFinite(gst) ? gst : 18,
      hsn_code: get("hsn_code") || null,
      description: get("description") || null,
      status: statusRaw === "inactive" ? "inactive" : "active",
      errors,
    });
  }

  return { headerError: null, rows };
}
