"use client";

import React, { useState } from "react";
import { Package, Plus, Upload, Search } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";
import {
  INDUSTRY_CATEGORIES,
  INDUSTRY_LABELS,
  IndustryType,
} from "@/types/domain";

export default function ProductsPage() {
  const { toast } = useToast();
  const [industry, setIndustry] = useState<IndustryType>("fashion");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [search, setSearch] = useState("");

  const categories = ["All", ...INDUSTRY_CATEGORIES[industry]];

  const handlePendingAction = (actionLabel: string) => {
    toast({
      title: `${actionLabel} ready in Phase 3`,
      description:
        "Product CRUD, variants, wholesale pricing tiers, and CSV import will be connected to Supabase in Phase 3.",
      variant: "info",
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Catalogue"
        description="Manage wholesale products, SKU variants, MOQ, and quantity-based pricing tiers."
        actions={
          <>
            <button
              type="button"
              onClick={() => handlePendingAction("CSV Import")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import CSV</span>
            </button>
            <button
              type="button"
              onClick={() => handlePendingAction("Add Product")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Product</span>
            </button>
          </>
        }
      />

      {/* Industry & Category Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="industry-select" className="text-xs font-medium text-slate-600">
            Industry:
          </label>
          <select
            id="industry-select"
            value={industry}
            onChange={(e) => {
              setIndustry(e.target.value as IndustryType);
              setSelectedCategory("All");
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            {(Object.keys(INDUSTRY_LABELS) as IndustryType[]).map((key) => (
              <option key={key} value={key}>
                {INDUSTRY_LABELS[key]}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1.5 sm:ml-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedCategory === cat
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
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU or product..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <EmptyState
        icon={Package}
        title={`No ${selectedCategory === "All" ? "" : `${selectedCategory} `}products yet`}
        description={`Your ${INDUSTRY_LABELS[industry]} catalogue is empty. Add products with flexible attributes, variants, MOQ, and quantity-based pricing tiers.`}
        action={
          <button
            type="button"
            onClick={() => handlePendingAction("Add Product")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add First Product</span>
          </button>
        }
      />
    </div>
  );
}
