"use client";

import React, { useState } from "react";
import { X, Plus, Trash2, Upload, ImageIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import {
  INDUSTRY_CATEGORIES,
  INDUSTRY_LABELS,
  IndustryType,
  PRODUCT_UNITS,
  ProductImageItem,
  ProductRecord,
  ProductStatus,
} from "@/types/domain";
import { INDUSTRY_ATTRIBUTE_FIELDS } from "@/lib/products/attributes";
import { validatePricingTiers } from "@/lib/products/pricing";
import { generateVariantSku } from "@/lib/products/sku";

interface VariantDraft {
  id?: string;
  sku: string;
  skuManuallyEdited: boolean;
  variant_name: string;
  size: string;
  colour: string;
  design: string;
  wholesale_price: string;
  stock_quantity: string;
  is_active: boolean;
}

interface TierDraft {
  id?: string;
  min_qty: string;
  max_qty: string;
  unit_price: string;
}

interface CustomAttrDraft {
  key: string;
  value: string;
}

interface ProductFormModalProps {
  businessId: string;
  defaultIndustry: IndustryType;
  product: ProductRecord | null;
  onClose: () => void;
  onSaved: () => void;
}

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function ProductFormModal({
  businessId,
  defaultIndustry,
  product,
  onClose,
  onSaved,
}: ProductFormModalProps) {
  const { toast } = useToast();
  const isEditing = Boolean(product);

  const initialIndustry: IndustryType = product?.industry ?? defaultIndustry;
  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [industry, setIndustry] = useState<IndustryType>(initialIndustry);
  const [category, setCategory] = useState(
    product?.category ?? INDUSTRY_CATEGORIES[initialIndustry][0]
  );
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [unit, setUnit] = useState(product?.unit ?? "piece");
  const [moq, setMoq] = useState(String(product?.moq ?? 1));
  const [basePrice, setBasePrice] = useState(
    String(product?.base_wholesale_price ?? 0)
  );
  const [stockQty, setStockQty] = useState(String(product?.stock_quantity ?? 0));
  const [gstRate, setGstRate] = useState(String(product?.gst_rate ?? 18));
  const [hsnCode, setHsnCode] = useState(product?.hsn_code ?? "");
  const [status, setStatus] = useState<ProductStatus>(product?.status ?? "active");
  const [description, setDescription] = useState(product?.description ?? "");

  const [attributes, setAttributes] = useState<Record<string, string>>(
    product?.attributes ?? {}
  );
  const [customAttrs, setCustomAttrs] = useState<CustomAttrDraft[]>(() => {
    if (!product?.attributes) return [];
    const knownKeys = new Set(
      INDUSTRY_ATTRIBUTE_FIELDS[initialIndustry].map((f) => f.key)
    );
    return Object.entries(product.attributes)
      .filter(([k]) => !knownKeys.has(k))
      .map(([key, value]) => ({ key, value }));
  });

  const [variants, setVariants] = useState<VariantDraft[]>(
    (product?.variants ?? []).map((v) => ({
      id: v.id,
      sku: v.sku,
      skuManuallyEdited: true, // Preserve existing saved variant SKUs
      variant_name: v.variant_name,
      size: v.size ?? "",
      colour: v.colour ?? "",
      design: v.design ?? "",
      wholesale_price: String(v.wholesale_price),
      stock_quantity: String(v.stock_quantity),
      is_active: v.is_active,
    }))
  );

  const [tiers, setTiers] = useState<TierDraft[]>(
    (product?.pricing_tiers ?? []).map((t) => ({
      id: t.id,
      min_qty: String(t.min_qty),
      max_qty: t.max_qty === null ? "" : String(t.max_qty),
      unit_price: String(t.unit_price),
    }))
  );

  const [images, setImages] = useState<ProductImageItem[]>(product?.images ?? []);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleParentSkuChange = (nextParentSku: string) => {
    setSku(nextParentSku);
    setVariants((prev) => {
      const nextList = [...prev];
      for (let i = 0; i < nextList.length; i++) {
        if (!nextList[i].skuManuallyEdited) {
          const otherSkus = nextList
            .filter((_, idx) => idx !== i)
            .map((item) => item.sku);
          nextList[i] = {
            ...nextList[i],
            sku: generateVariantSku({
              parentSku: nextParentSku,
              size: nextList[i].size,
              colour: nextList[i].colour,
              design: nextList[i].design,
              variantName: nextList[i].variant_name,
              existingSkus: otherSkus,
            }),
          };
        }
      }
      return nextList;
    });
  };

  const handleVariantFieldChange = (
    idx: number,
    patch: Partial<VariantDraft>
  ) => {
    setVariants((prev) => {
      const updated = { ...prev[idx], ...patch };
      const shouldRegenSku =
        !updated.skuManuallyEdited &&
        ("size" in patch ||
          "colour" in patch ||
          "design" in patch ||
          "variant_name" in patch);

      if (shouldRegenSku) {
        const otherSkus = prev
          .filter((_, i) => i !== idx)
          .map((item) => item.sku);
        updated.sku = generateVariantSku({
          parentSku: sku,
          size: updated.size,
          colour: updated.colour,
          design: updated.design,
          variantName: updated.variant_name,
          existingSkus: otherSkus,
        });
      }

      return prev.map((item, i) => (i === idx ? updated : item));
    });
  };

  const handleAddVariant = () => {
    setVariants((prev) => {
      const generatedSku = generateVariantSku({
        parentSku: sku,
        existingSkus: prev.map((item) => item.sku),
      });
      return [
        ...prev,
        {
          sku: generatedSku,
          skuManuallyEdited: false,
          variant_name: "",
          size: "",
          colour: "",
          design: "",
          wholesale_price: basePrice || "0",
          stock_quantity: "0",
          is_active: true,
        },
      ];
    });
  };

  const handleAddTier = () => {
    setTiers((prev) => {
      const last = prev[prev.length - 1];
      let nextMin = "10";
      if (last) {
        const lastMax = Number(last.max_qty);
        const lastMin = Number(last.min_qty);
        if (last.max_qty.trim() !== "" && Number.isFinite(lastMax) && lastMax >= 1) {
          nextMin = String(lastMax + 1);
        } else if (Number.isFinite(lastMin) && lastMin >= 1) {
          nextMin = String(lastMin + 10);
        }
      }
      return [
        ...prev,
        { min_qty: nextMin, max_qty: "", unit_price: basePrice || "0" },
      ];
    });
  };

  const handleIndustryChange = (nextIndustry: IndustryType) => {
    setIndustry(nextIndustry);
    setCategory(INDUSTRY_CATEGORIES[nextIndustry][0]);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingImage(true);
    try {
      const supabase = createClient();
      const uploaded: ProductImageItem[] = [];

      for (const file of Array.from(files)) {
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
          toast({
            title: "Invalid file type",
            description: `${file.name}: Only JPG, PNG, and WEBP images are allowed.`,
            variant: "error",
          });
          continue;
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
          toast({
            title: "File too large",
            description: `${file.name}: Maximum allowed size is 5 MB.`,
            variant: "error",
          });
          continue;
        }

        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `${businessId}/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 7)}-${safeName}`;

        const { error: uploadErr } = await supabase.storage
          .from("product-images")
          .upload(storagePath, file, { upsert: false });

        if (uploadErr) {
          toast({
            title: "Image upload failed",
            description: uploadErr.message,
            variant: "error",
          });
          continue;
        }

        const { data: publicUrlData } = supabase.storage
          .from("product-images")
          .getPublicUrl(storagePath);

        uploaded.push({
          url: publicUrlData.publicUrl,
          path: storagePath,
          name: file.name,
        });
      }

      if (uploaded.length > 0) {
        setImages((prev) => [...prev, ...uploaded]);
        toast({
          title: "Images uploaded",
          description: `${uploaded.length} image(s) added.`,
          variant: "success",
        });
      }
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleRemoveImage = async (img: ProductImageItem) => {
    const supabase = createClient();
    await supabase.storage.from("product-images").remove([img.path]);
    setImages((prev) => prev.filter((item) => item.path !== img.path));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsedMoq = Number(moq);
    const parsedBasePrice = Number(basePrice);
    const parsedStock = Number(stockQty);
    const parsedGst = Number(gstRate);

    if (!Number.isInteger(parsedMoq) || parsedMoq < 1) {
      toast({
        title: "Invalid MOQ",
        description: "Minimum order quantity must be at least 1.",
        variant: "error",
      });
      return;
    }
    if (!Number.isFinite(parsedBasePrice) || parsedBasePrice < 0) {
      toast({
        title: "Invalid wholesale price",
        description: "Base wholesale price must be 0 or greater.",
        variant: "error",
      });
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      toast({
        title: "Invalid stock quantity",
        description: "Stock quantity must be 0 or greater.",
        variant: "error",
      });
      return;
    }

    const parsedTiers = tiers.map((t) => ({
      min_qty: Number(t.min_qty),
      max_qty: t.max_qty.trim() === "" ? null : Number(t.max_qty),
      unit_price: Number(t.unit_price),
    }));
    const tierError = validatePricingTiers(parsedTiers);
    if (tierError) {
      toast({
        title: "Invalid pricing tier",
        description: tierError,
        variant: "error",
      });
      return;
    }

    const seenVariantSkus = new Set<string>();
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      if (!v.sku.trim() || !v.variant_name.trim()) {
        toast({
          title: "Invalid variant",
          description: `Variant ${i + 1} requires both a Variant Name and Variant SKU.`,
          variant: "error",
        });
        return;
      }
      const normalizedSku = v.sku.trim().toUpperCase();
      if (seenVariantSkus.has(normalizedSku)) {
        toast({
          title: "Duplicate variant SKU",
          description: `Variant SKU "${v.sku.trim()}" is used more than once on this product.`,
          variant: "error",
        });
        return;
      }
      seenVariantSkus.add(normalizedSku);
      if (
        !Number.isFinite(Number(v.wholesale_price)) ||
        Number(v.wholesale_price) < 0
      ) {
        toast({
          title: "Invalid variant price",
          description: `Variant ${i + 1}: Variant Price cannot be negative.`,
          variant: "error",
        });
        return;
      }
      if (
        !Number.isInteger(Number(v.stock_quantity)) ||
        Number(v.stock_quantity) < 0
      ) {
        toast({
          title: "Invalid variant stock",
          description: `Variant ${i + 1}: Stock Quantity must be 0 or greater.`,
          variant: "error",
        });
        return;
      }
    }

    // Merge industry attributes & custom attributes
    const mergedAttributes: Record<string, string> = {};
    for (const field of INDUSTRY_ATTRIBUTE_FIELDS[industry]) {
      const val = (attributes[field.key] ?? "").trim();
      if (val) mergedAttributes[field.key] = val;
    }
    for (const item of customAttrs) {
      const k = item.key.trim();
      const v = item.value.trim();
      if (k && v) mergedAttributes[k] = v;
    }

    setSaving(true);
    try {
      const supabase = createClient();

      const payload = {
        business_id: businessId,
        name: name.trim(),
        sku: sku.trim(),
        industry,
        category,
        brand: brand.trim() || null,
        description: description.trim() || null,
        unit,
        moq: parsedMoq,
        base_wholesale_price: parsedBasePrice,
        stock_quantity: parsedStock,
        gst_rate: parsedGst,
        hsn_code: hsnCode.trim() || null,
        attributes: mergedAttributes,
        images,
        status,
      };

      let productId = product?.id;

      if (isEditing && productId) {
        const { error: updErr } = await supabase
          .from("products")
          .update(payload)
          .eq("id", productId)
          .eq("business_id", businessId);
        if (updErr) {
          toast({
            title: "Failed to update product",
            description: updErr.message,
            variant: "error",
          });
          return;
        }
      } else {
        const { data: inserted, error: insErr } = await supabase
          .from("products")
          .insert(payload)
          .select("id")
          .single();
        if (insErr || !inserted) {
          toast({
            title: "Failed to create product",
            description: insErr?.message ?? "Unknown error",
            variant: "error",
          });
          return;
        }
        productId = inserted.id;
      }

      // Sync variants (replace cleanly for this product)
      const { error: delVarErr } = await supabase
        .from("product_variants")
        .delete()
        .eq("product_id", productId)
        .eq("business_id", businessId);
      if (delVarErr) {
        toast({
          title: "Variant sync failed",
          description: delVarErr.message,
          variant: "error",
        });
        return;
      }

      if (variants.length > 0) {
        const variantRows = variants.map((v) => ({
          business_id: businessId,
          product_id: productId,
          sku: v.sku.trim(),
          variant_name: v.variant_name.trim(),
          size: v.size.trim() || null,
          colour: v.colour.trim() || null,
          design: v.design.trim() || null,
          wholesale_price: Number(v.wholesale_price),
          stock_quantity: Number(v.stock_quantity) || 0,
          is_active: v.is_active,
        }));
        const { error: insVarErr } = await supabase
          .from("product_variants")
          .insert(variantRows);
        if (insVarErr) {
          toast({
            title: "Failed to save variants",
            description: insVarErr.message,
            variant: "error",
          });
          return;
        }
      }

      // Sync pricing tiers
      const { error: delTierErr } = await supabase
        .from("product_pricing_tiers")
        .delete()
        .eq("product_id", productId)
        .eq("business_id", businessId);
      if (delTierErr) {
        toast({
          title: "Pricing tier sync failed",
          description: delTierErr.message,
          variant: "error",
        });
        return;
      }

      if (parsedTiers.length > 0) {
        const tierRows = parsedTiers.map((t) => ({
          business_id: businessId,
          product_id: productId,
          min_qty: t.min_qty,
          max_qty: t.max_qty,
          unit_price: t.unit_price,
        }));
        const { error: insTierErr } = await supabase
          .from("product_pricing_tiers")
          .insert(tierRows);
        if (insTierErr) {
          toast({
            title: "Failed to save pricing tiers",
            description: insTierErr.message,
            variant: "error",
          });
          return;
        }
      }

      toast({
        title: isEditing ? "Product updated" : "Product created",
        description: `${name.trim()} has been saved to your catalogue.`,
        variant: "success",
      });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const industryFields = INDUSTRY_ATTRIBUTE_FIELDS[industry];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {isEditing ? "Edit Product" : "Add New Product"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Core Details */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Basic Information
            </h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Cotton Formal Slim-Fit Shirt"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  SKU *
                </label>
                <input
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => handleParentSkuChange(e.target.value)}
                  placeholder="SHIRT-001"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Industry *
                </label>
                <select
                  value={industry}
                  onChange={(e) => handleIndustryChange(e.target.value as IndustryType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {(Object.keys(INDUSTRY_LABELS) as IndustryType[]).map((key) => (
                    <option key={key} value={key}>
                      {INDUSTRY_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {INDUSTRY_CATEGORIES[industry].map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Brand
                </label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Optional brand name"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Base Wholesale Price (INR) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  MOQ *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={moq}
                  onChange={(e) => setMoq(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Unit *
                </label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {PRODUCT_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Stock Quantity *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  GST Rate (%)
                </label>
                <select
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="0">0%</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                  <option value="28">28%</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  HSN Code
                </label>
                <input
                  type="text"
                  value={hsnCode}
                  onChange={(e) => setHsnCode(e.target.value)}
                  placeholder="e.g. 6205"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProductStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Product summary, packaging notes, or quality grade..."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Industry-Specific Attributes */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {INDUSTRY_LABELS[industry]} Attributes
              </h3>
              <button
                type="button"
                onClick={() =>
                  setCustomAttrs((prev) => [...prev, { key: "", value: "" }])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Custom Attribute</span>
              </button>
            </div>

            {industryFields.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {industryFields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium text-slate-700">
                      {field.label}
                    </label>
                    <input
                      type="text"
                      value={attributes[field.key] ?? ""}
                      onChange={(e) =>
                        setAttributes((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      placeholder={field.placeholder}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}

            {customAttrs.length > 0 && (
              <div className="space-y-2">
                {customAttrs.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.key}
                      onChange={(e) =>
                        setCustomAttrs((prev) =>
                          prev.map((a, i) =>
                            i === idx ? { ...a, key: e.target.value } : a
                          )
                        )
                      }
                      placeholder="Attribute name"
                      className="w-1/3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      value={item.value}
                      onChange={(e) =>
                        setCustomAttrs((prev) =>
                          prev.map((a, i) =>
                            i === idx ? { ...a, value: e.target.value } : a
                          )
                        )
                      }
                      placeholder="Attribute value"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCustomAttrs((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Product Variants */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Product Variants ({variants.length})
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Variant SKU is automatically generated from the product SKU and attributes, and can be manually edited.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddVariant}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Variant</span>
              </button>
            </div>

            {variants.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
                No variants added yet. Click <span className="font-medium text-slate-700">Add Variant</span> to define size, colour, SKU, price, or stock variations.
              </div>
            ) : (
              <div className="space-y-3">
                {variants.map((v, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Variant {idx + 1}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            v.skuManuallyEdited
                              ? "bg-slate-200 text-slate-700"
                              : "bg-indigo-100 text-indigo-700"
                          }`}
                        >
                          {v.skuManuallyEdited ? "Manual SKU" : "Auto SKU"}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            v.id &&
                            !window.confirm(
                              `Remove variant "${v.variant_name || v.sku}"?`
                            )
                          ) {
                            return;
                          }
                          setVariants((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                        aria-label={`Remove variant ${idx + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>

                    <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-12">
                      <div className="lg:col-span-3">
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Variant Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Black Shirt L"
                          value={v.variant_name}
                          onChange={(e) =>
                            handleVariantFieldChange(idx, {
                              variant_name: e.target.value,
                            })
                          }
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="lg:col-span-3">
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Variant SKU <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="SHIRT-001-L-BLK"
                          value={v.sku}
                          onChange={(e) =>
                            handleVariantFieldChange(idx, {
                              sku: e.target.value.toUpperCase(),
                              skuManuallyEdited: true,
                            })
                          }
                          className={`h-9 w-full rounded-lg border px-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none ${
                            v.skuManuallyEdited
                              ? "border-slate-300 bg-white"
                              : "border-indigo-200 bg-indigo-50/40"
                          }`}
                        />
                      </div>

                      <div className="lg:col-span-1">
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Size
                        </label>
                        <input
                          type="text"
                          placeholder="L"
                          value={v.size}
                          onChange={(e) =>
                            handleVariantFieldChange(idx, {
                              size: e.target.value,
                            })
                          }
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Colour
                        </label>
                        <input
                          type="text"
                          placeholder="Black"
                          value={v.colour}
                          onChange={(e) =>
                            handleVariantFieldChange(idx, {
                              colour: e.target.value,
                            })
                          }
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Variant Price (INR)
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400">
                            INR
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="450"
                            value={v.wholesale_price}
                            onChange={(e) =>
                              handleVariantFieldChange(idx, {
                                wholesale_price: e.target.value,
                              })
                            }
                            className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-1">
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Stock Quantity
                        </label>
                        <input
                          type="number"
                          min="0"
                          placeholder="150"
                          value={v.stock_quantity}
                          onChange={(e) =>
                            handleVariantFieldChange(idx, {
                              stock_quantity: e.target.value,
                            })
                          }
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Quantity-based Pricing Tiers */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Quantity-Based Wholesale Pricing Tiers ({tiers.length})
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Customers ordering within a quantity range automatically receive the corresponding wholesale unit price.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddTier}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Tier</span>
              </button>
            </div>

            {tiers.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
                No pricing tiers configured. Click <span className="font-medium text-slate-700">Add Tier</span> to offer volume discounts based on order quantity.
              </div>
            ) : (
              <div className="space-y-3">
                {tiers.map((tier, idx) => {
                  const isUnlimitedLast =
                    idx === tiers.length - 1 && tier.max_qty.trim() === "";
                  return (
                    <div
                      key={idx}
                      className={`rounded-lg border p-3.5 ${
                        isUnlimitedLast
                          ? "border-indigo-200 bg-indigo-50/30"
                          : "border-slate-200 bg-slate-50/80"
                      }`}
                    >
                      <div className="mb-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Tier {idx + 1}
                          </span>
                          {isUnlimitedLast && (
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                              Unlimited final tier
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setTiers((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                          aria-label={`Remove tier ${idx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>

                      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Minimum Quantity <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            placeholder="e.g. 10"
                            value={tier.min_qty}
                            onChange={(e) =>
                              setTiers((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, min_qty: e.target.value } : item
                                )
                              )
                            }
                            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Maximum Quantity
                          </label>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            placeholder="Unlimited"
                            value={tier.max_qty}
                            onChange={(e) =>
                              setTiers((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, max_qty: e.target.value } : item
                                )
                              )
                            }
                            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                          <p className="mt-1 text-[11px] text-slate-500">
                            Leave blank for unlimited quantity.
                          </p>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Unit Price (INR) <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400">
                              INR
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="450"
                              value={tier.unit_price}
                              onChange={(e) =>
                                setTiers((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, unit_price: e.target.value }
                                      : item
                                  )
                                )
                              }
                              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Product Images */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Product Images ({images.length})
              </h3>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadingImage ? "Uploading..." : "Upload Images"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploadingImage}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>

            {images.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                <ImageIcon className="h-4 w-4 text-slate-400" />
                <span>JPG, PNG, or WEBP up to 5 MB each.</span>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                {images.map((img) => (
                  <div
                    key={img.path}
                    className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.url}
                      alt={img.name}
                      className="h-24 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(img)}
                      className="absolute right-1 top-1 rounded bg-slate-900/75 p-1 text-white opacity-90 hover:bg-rose-600"
                      aria-label={`Delete ${img.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : isEditing
                  ? "Save Changes"
                  : "Create Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
