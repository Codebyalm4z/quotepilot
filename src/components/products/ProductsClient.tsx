"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Package,
  Plus,
  Upload,
  Search,
  Eye,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import {
  INDUSTRY_CATEGORIES,
  INDUSTRY_LABELS,
  IndustryType,
  ProductRecord,
} from "@/types/domain";
import { ProductFormModal } from "./ProductFormModal";
import { ProductDetailModal } from "./ProductDetailModal";
import { CsvImportModal } from "./CsvImportModal";

interface ProductsClientProps {
  businessId: string;
  defaultIndustry: IndustryType;
}

const PAGE_SIZE = 10;

export function ProductsClient({
  businessId,
  defaultIndustry,
}: ProductsClientProps) {
  const { toast } = useToast();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [industryFilter, setIndustryFilter] = useState<"all" | IndustryType>(
    "all"
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all"
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(
    null
  );
  const [viewingProduct, setViewingProduct] = useState<ProductRecord | null>(
    null
  );
  const [csvOpen, setCsvOpen] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      let query = supabase
        .from("products")
        .select(
          `
          *,
          variants:product_variants(*),
          pricing_tiers:product_pricing_tiers(*)
        `,
          { count: "exact" }
        )
        .eq("business_id", businessId)
        .order("created_at", { ascending: false });

      if (industryFilter !== "all") {
        query = query.eq("industry", industryFilter);
      }
      if (categoryFilter !== "All") {
        query = query.eq("category", categoryFilter);
      }
      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }
      if (search.trim()) {
        const term = search.trim();
        query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%`);
      }

      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, count, error: queryErr } = await query.range(from, to);

      if (queryErr) {
        setError(queryErr.message);
        return;
      }

      setProducts((data as ProductRecord[]) ?? []);
      setTotalCount(count ?? 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load product catalogue."
      );
    } finally {
      setLoading(false);
    }
  }, [businessId, industryFilter, categoryFilter, statusFilter, search, page]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void loadProducts();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadProducts]);

  const handleDeleteProduct = async (product: ProductRecord) => {
    if (
      !window.confirm(
        `Delete "${product.name}" (${product.sku})? This will also remove its variants and pricing tiers.`
      )
    ) {
      return;
    }

    const supabase = createClient();
    const { error: delErr } = await supabase
      .from("products")
      .delete()
      .eq("id", product.id)
      .eq("business_id", businessId);

    if (delErr) {
      toast({
        title: "Delete failed",
        description: delErr.message,
        variant: "error",
      });
      return;
    }

    toast({
      title: "Product deleted",
      description: `${product.name} has been removed.`,
      variant: "success",
    });
    setViewingProduct(null);
    loadProducts();
  };

  const activeCategories =
    industryFilter === "all"
      ? ["All"]
      : ["All", ...INDUSTRY_CATEGORIES[industryFilter]];
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Catalogue"
        description="Manage wholesale products, SKU variants, MOQ, and quantity-based pricing tiers."
        actions={
          <>
            <button
              type="button"
              onClick={() => setCsvOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Product</span>
            </button>
          </>
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={industryFilter}
              onChange={(e) => {
                setIndustryFilter(e.target.value as "all" | IndustryType);
                setCategoryFilter("All");
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Industries</option>
              {(Object.keys(INDUSTRY_LABELS) as IndustryType[]).map((key) => (
                <option key={key} value={key}>
                  {INDUSTRY_LABELS[key]}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "all" | "active" | "inactive");
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <div className="flex flex-wrap gap-1">
              {activeCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat);
                    setPage(1);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    categoryFilter === cat
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search SKU or product name..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadProducts} />
      ) : products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No products found"
          description="Add your first wholesale product with industry-specific attributes, variants, MOQ, and quantity-based pricing tiers, or import via CSV."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setCsvOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add First Product</span>
              </button>
            </div>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">MOQ</th>
                  <th className="px-4 py-3 font-medium">Wholesale Price</th>
                  <th className="px-4 py-3 font-medium">Variants</th>
                  <th className="px-4 py-3 font-medium">Stock</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((product) => (
                  <tr key={product.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {product.images?.[0]?.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={product.images[0].url}
                            alt={product.name}
                            className="h-9 w-9 rounded-lg border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                            <Package className="h-4 w-4" />
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-slate-900">
                            {product.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {product.sku}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <span className="font-medium text-slate-800">
                        {product.category}
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        {INDUSTRY_LABELS[product.industry]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {product.moq} {product.unit}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      INR{" "}
                      {Number(product.base_wholesale_price).toLocaleString(
                        "en-IN"
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {product.variants?.length ?? 0}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {product.stock_quantity}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={
                          product.status === "active" ? "Approved" : "Expired"
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingProduct(product)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="View details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(product);
                            setFormOpen(true);
                          }}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                          title="Edit product"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(product)}
                          className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete product"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            <span>
              Showing {(page - 1) * PAGE_SIZE + 1} to{" "}
              {Math.min(page * PAGE_SIZE, totalCount)} of {totalCount} products
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span className="px-2">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {formOpen && (
        <ProductFormModal
          businessId={businessId}
          defaultIndustry={defaultIndustry}
          product={editingProduct}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            loadProducts();
          }}
        />
      )}

      {viewingProduct && (
        <ProductDetailModal
          product={viewingProduct}
          onClose={() => setViewingProduct(null)}
          onEdit={() => {
            setEditingProduct(viewingProduct);
            setViewingProduct(null);
            setFormOpen(true);
          }}
          onDelete={() => handleDeleteProduct(viewingProduct)}
        />
      )}

      {csvOpen && (
        <CsvImportModal
          businessId={businessId}
          defaultIndustry={defaultIndustry}
          onClose={() => setCsvOpen(false)}
          onImported={() => {
            setCsvOpen(false);
            loadProducts();
          }}
        />
      )}
    </div>
  );
}
