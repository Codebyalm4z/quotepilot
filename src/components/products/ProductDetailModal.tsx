"use client";

import React from "react";
import { X, Edit2, Trash2 } from "lucide-react";
import { INDUSTRY_LABELS, ProductRecord } from "@/types/domain";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface ProductDetailModalProps {
  product: ProductRecord;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onEdit,
  onDelete,
}: ProductDetailModalProps) {
  const attrEntries = Object.entries(product.attributes ?? {});
  const variants = product.variants ?? [];
  const tiers = [...(product.pricing_tiers ?? [])].sort(
    (a, b) => a.min_qty - b.min_qty
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              {product.name}
            </h2>
            <StatusBadge
              status={product.status === "active" ? "Approved" : "Expired"}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {product.images && product.images.length > 0 && (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {product.images.map((img) => (
                <div
                  key={img.path}
                  className="overflow-hidden rounded-lg border border-slate-200"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt={img.name}
                    className="h-28 w-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 text-xs">
            <div>
              <p className="text-slate-500">SKU</p>
              <p className="mt-0.5 font-mono font-medium text-slate-900">
                {product.sku}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Industry / Category</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {INDUSTRY_LABELS[product.industry]} / {product.category}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Base Wholesale Price</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                INR {Number(product.base_wholesale_price).toLocaleString("en-IN")} /{" "}
                {product.unit}
              </p>
            </div>
            <div>
              <p className="text-slate-500">MOQ</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {product.moq} {product.unit}(s)
              </p>
            </div>
            <div>
              <p className="text-slate-500">Stock Quantity</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {product.stock_quantity}
              </p>
            </div>
            <div>
              <p className="text-slate-500">GST / HSN</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {product.gst_rate}% {product.hsn_code ? `(HSN ${product.hsn_code})` : ""}
              </p>
            </div>
          </div>

          {product.description && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Description
              </h3>
              <p className="mt-1.5 text-sm text-slate-700">
                {product.description}
              </p>
            </div>
          )}

          {attrEntries.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Specifications & Attributes
              </h3>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {attrEntries.map(([key, val]) => (
                  <div
                    key={key}
                    className="flex justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span className="capitalize text-slate-500">
                      {key.replace(/_/g, " ")}
                    </span>
                    <span className="font-medium text-slate-900">{val}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {variants.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Variants ({variants.length})
              </h3>
              <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Variant</th>
                      <th className="px-3 py-2 font-medium">SKU</th>
                      <th className="px-3 py-2 font-medium">Size</th>
                      <th className="px-3 py-2 font-medium">Colour</th>
                      <th className="px-3 py-2 font-medium">Price</th>
                      <th className="px-3 py-2 font-medium">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {variants.map((v) => (
                      <tr key={v.id}>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {v.variant_name}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600">
                          {v.sku}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{v.size ?? "-"}</td>
                        <td className="px-3 py-2 text-slate-600">{v.colour ?? "-"}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          INR {Number(v.wholesale_price).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {v.stock_quantity}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tiers.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Quantity-Based Wholesale Pricing Tiers
              </h3>
              <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Quantity Range</th>
                      <th className="px-3 py-2 font-medium">Unit Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tiers.map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2 text-slate-700">
                          {t.max_qty
                            ? `${t.min_qty} - ${t.max_qty} ${product.unit}(s)`
                            : `${t.min_qty}+ ${product.unit}(s)`}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          INR {Number(t.unit_price).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Product</span>
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>Edit Product</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
