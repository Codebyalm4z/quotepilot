import type {
  ProductPricingTierRecord,
  ProductRecord,
  ProductVariantRecord,
} from "@/types/domain";
import { resolveWholesaleUnitPrice } from "@/lib/products/pricing";
import type {
  CatalogueMatchCandidate,
  EnquiryStatus,
  ExtractedEnquiryData,
  ExtractedEnquiryItem,
  MatchedEnquiryItem,
  MissingInfoItem,
} from "./types";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function singularize(word: string): string {
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("s") && word.length > 3) return word.slice(0, -1);
  return word;
}

function scoreProductAndVariant(
  item: ExtractedEnquiryItem,
  product: ProductRecord,
  variant: ProductVariantRecord | null
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;

  const itemNameLower = item.product_name.toLowerCase();
  const itemCatLower = (item.category ?? "").toLowerCase();
  const prodNameLower = product.name.toLowerCase();
  const prodCatLower = product.category.toLowerCase();
  const prodSkuLower = product.sku.toLowerCase();
  const varSkuLower = (variant?.sku ?? "").toLowerCase();

  // Exact SKU match
  if (
    itemNameLower.includes(prodSkuLower) ||
    (varSkuLower && itemNameLower.includes(varSkuLower))
  ) {
    score += 70;
    reasons.push("Exact SKU match");
  }

  // Exact name match
  if (prodNameLower === itemNameLower) {
    score += 50;
    reasons.push("Exact product name match");
  }

  // Category match (singular/plural aware)
  if (
    itemCatLower &&
    singularize(itemCatLower) === singularize(prodCatLower)
  ) {
    score += 30;
    reasons.push(`Category matches (${product.category})`);
  } else {
    const itemTokens = tokenize(item.product_name).map(singularize);
    const catToken = singularize(prodCatLower);
    if (itemTokens.includes(catToken)) {
      score += 25;
      reasons.push(`Matches category keyword (${product.category})`);
    }
  }

  // Token overlap with product name
  const queryTokens = new Set(tokenize(item.product_name).map(singularize));
  const nameTokens = tokenize(product.name).map(singularize);
  let overlap = 0;
  for (const t of nameTokens) {
    if (queryTokens.has(t)) overlap++;
  }
  if (overlap > 0) {
    score += Math.min(30, overlap * 12);
    reasons.push(`${overlap} name keyword match(es)`);
  }

  // Industry match
  if (item.industry && item.industry === product.industry) {
    score += 10;
  }

  // Material match
  const prodMaterial = (
    product.attributes?.material ??
    product.attributes?.fabric_type ??
    ""
  ).toLowerCase();
  if (
    item.material &&
    prodMaterial &&
    prodMaterial.includes(item.material.toLowerCase())
  ) {
    score += 15;
    reasons.push(`Material matches (${item.material})`);
  }

  // Brand / Grade / Model match
  if (
    item.brand &&
    product.brand &&
    product.brand.toLowerCase().includes(item.brand.toLowerCase())
  ) {
    score += 15;
    reasons.push(`Brand matches (${product.brand})`);
  }
  const prodGrade = (product.attributes?.grade ?? "").toLowerCase();
  if (item.grade && prodGrade && prodGrade.includes(item.grade.toLowerCase())) {
    score += 20;
    reasons.push(`Grade matches (${item.grade})`);
  }
  const prodModel = (product.attributes?.model ?? "").toLowerCase();
  if (item.model && prodModel && prodModel.includes(item.model.toLowerCase())) {
    score += 20;
    reasons.push(`Model matches (${item.model})`);
  }

  // Variant colour / size matching
  if (variant) {
    const varColour = (variant.colour ?? "").toLowerCase();
    const varSize = (variant.size ?? "").toLowerCase();
    if (item.colour && varColour && varColour === item.colour.toLowerCase()) {
      score += 20;
      reasons.push(`Variant colour matches (${variant.colour})`);
    }
    if (
      item.sizes.length > 0 &&
      varSize &&
      item.sizes.some((s) => s.toLowerCase() === varSize)
    ) {
      score += 20;
      reasons.push(`Variant size matches (${variant.size})`);
    }
  } else {
    const prodColour = (product.attributes?.colour ?? "").toLowerCase();
    if (
      item.colour &&
      prodColour &&
      prodColour.includes(item.colour.toLowerCase())
    ) {
      score += 12;
      reasons.push(`Colour matches (${item.colour})`);
    }
  }

  return { score, reasons };
}

/**
 * Deterministically matches AI-extracted items against the authenticated business's
 * actual Supabase product catalogue. Never invents products, prices, or stock.
 */
export function matchExtractedItemsToCatalogue(params: {
  extracted: ExtractedEnquiryData;
  catalogue: ProductRecord[];
  businessState?: string | null;
}): {
  matchedProducts: MatchedEnquiryItem[];
  missingInformation: MissingInfoItem[];
  suggestedStatus: EnquiryStatus;
} {
  const { extracted, catalogue, businessState } = params;
  const activeCatalogue = catalogue.filter((p) => p.status === "active");

  const matchedProducts: MatchedEnquiryItem[] = [];
  const missingInformation: MissingInfoItem[] = [];

  if (!extracted.items || extracted.items.length === 0) {
    missingInformation.push({
      field: "items",
      item_id: null,
      item_label: null,
      message: "No product items could be identified from the enquiry message.",
      severity: "required",
    });
  }

  if (!extracted.delivery_location) {
    missingInformation.push({
      field: "delivery_location",
      item_id: null,
      item_label: null,
      message:
        "Delivery location / Place of Supply is missing (needed to determine CGST+SGST vs IGST).",
      severity: "recommended",
    });
  }

  if (!businessState?.trim()) {
    missingInformation.push({
      field: "business_state",
      item_id: null,
      item_label: null,
      message:
        "Your business registration state is missing in Settings (needed for automatic GST mode detection).",
      severity: "recommended",
    });
  }

  for (const item of extracted.items) {
    const candidates: CatalogueMatchCandidate[] = [];

    for (const product of activeCatalogue) {
      const variants = (product.variants ?? []).filter((v) => v.is_active);
      const targets: Array<ProductVariantRecord | null> =
        variants.length > 0 ? variants : [null];

      for (const variant of targets) {
        const { score, reasons } = scoreProductAndVariant(
          item,
          product,
          variant
        );
        // Threshold prevents matching completely unrelated products
        if (score < 25) continue;

        const tiers = (product.pricing_tiers ?? []) as ProductPricingTierRecord[];
        const resolvedUnitPrice =
          item.quantity !== null
            ? resolveWholesaleUnitPrice({
                basePrice: Number(product.base_wholesale_price),
                variantPrice: variant ? Number(variant.wholesale_price) : null,
                tiers,
                quantity: item.quantity,
                variantId: variant?.id ?? null,
              })
            : null;

        candidates.push({
          product_id: product.id,
          product_name: product.name,
          sku: product.sku,
          category: product.category,
          industry: product.industry,
          unit: product.unit,
          moq: product.moq,
          stock_quantity: product.stock_quantity,
          gst_rate: Number(product.gst_rate),
          base_wholesale_price: Number(product.base_wholesale_price),
          variant_id: variant?.id ?? null,
          variant_name: variant?.variant_name ?? null,
          variant_sku: variant?.sku ?? null,
          variant_price: variant ? Number(variant.wholesale_price) : null,
          variant_stock: variant ? variant.stock_quantity : null,
          resolved_unit_price: resolvedUnitPrice,
          confidence: score >= 60 ? "exact" : "possible",
          score,
          reason: reasons.join("; "),
        });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const topCandidates = candidates.slice(0, 5);
    const best = topCandidates[0] ?? null;

    let matchStatus: "exact" | "possible" | "unmatched" = "unmatched";
    let moqWarning: string | null = null;
    let pricingWarning: string | null = null;
    let stockWarning: string | null = null;
    let reason = "No matching product found in your active catalogue.";

    if (best) {
      matchStatus = best.confidence;
      reason = best.reason || "Matched against active catalogue.";

      // Check ambiguity when top two candidates have very close scores
      if (
        topCandidates.length > 1 &&
        topCandidates[0].score - topCandidates[1].score <= 5 &&
        topCandidates[0].product_id !== topCandidates[1].product_id
      ) {
        matchStatus = "possible";
        reason = `Multiple similar products matched (${topCandidates[0].product_name}, ${topCandidates[1].product_name}). Please confirm selection.`;
        missingInformation.push({
          field: "product_match",
          item_id: item.id,
          item_label: item.product_name,
          message: `Product match is ambiguous for "${item.product_name}". Please select the exact catalogue item.`,
          severity: "required",
        });
      }

      if (item.quantity === null) {
        pricingWarning = "Quantity is missing; supplier tier price cannot be resolved.";
        missingInformation.push({
          field: "quantity",
          item_id: item.id,
          item_label: item.product_name,
          message: `Quantity missing for "${item.product_name}".`,
          severity: "required",
        });
      } else if (item.quantity < best.moq) {
        moqWarning = `Requested quantity (${item.quantity}) is below supplier MOQ (${best.moq} ${best.unit}).`;
        missingInformation.push({
          field: "moq",
          item_id: item.id,
          item_label: item.product_name,
          message: moqWarning,
          severity: "recommended",
        });
      }

      const availableStock =
        best.variant_id !== null ? best.variant_stock : best.stock_quantity;
      if (availableStock === null || availableStock === undefined) {
        stockWarning = "Stock quantity not recorded for this item.";
      } else if (item.quantity !== null && item.quantity > availableStock) {
        stockWarning = `Requested quantity (${item.quantity}) exceeds current recorded stock (${availableStock}).`;
      }

      // Fashion variant missing info checks
      if (best.industry === "fashion" && best.variant_id !== null) {
        if (item.sizes.length === 0) {
          missingInformation.push({
            field: "size",
            item_id: item.id,
            item_label: item.product_name,
            message: `Size not specified for "${item.product_name}". Please confirm variant size.`,
            severity: "recommended",
          });
        }
        if (!item.colour) {
          missingInformation.push({
            field: "colour",
            item_id: item.id,
            item_label: item.product_name,
            message: `Colour not specified for "${item.product_name}". Please confirm variant colour.`,
            severity: "recommended",
          });
        }
      }
    } else {
      missingInformation.push({
        field: "product_match",
        item_id: item.id,
        item_label: item.product_name,
        message: `No catalogue match found for "${item.product_name}". Select a product manually or add it to your catalogue.`,
        severity: "required",
      });
      if (item.quantity === null) {
        missingInformation.push({
          field: "quantity",
          item_id: item.id,
          item_label: item.product_name,
          message: `Quantity missing for "${item.product_name}".`,
          severity: "required",
        });
      }
    }

    matchedProducts.push({
      extracted_item_id: item.id,
      product_name: item.product_name,
      quantity: item.quantity,
      match_status: matchStatus,
      selected_product_id: best?.product_id ?? null,
      selected_variant_id: best?.variant_id ?? null,
      verified_unit_price: best?.resolved_unit_price ?? null,
      verified_moq: best?.moq ?? null,
      verified_stock:
        best !== null
          ? best.variant_id !== null
            ? best.variant_stock
            : best.stock_quantity
          : null,
      verified_gst_rate: best?.gst_rate ?? null,
      verified_unit: best?.unit ?? null,
      moq_warning: moqWarning,
      pricing_warning: pricingWarning,
      stock_warning: stockWarning,
      reason,
      candidates: topCandidates,
      user_selected: false,
    });
  }

  const hasRequiredMissing = missingInformation.some(
    (m) => m.severity === "required"
  );
  const suggestedStatus: EnquiryStatus = hasRequiredMissing
    ? "needs_information"
    : "ready_for_review";

  return {
    matchedProducts,
    missingInformation,
    suggestedStatus,
  };
}
