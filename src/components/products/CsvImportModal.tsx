"use client";

import React, { useState } from "react";
import { X, Download, Upload, AlertCircle, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import { INDUSTRY_LABELS, IndustryType } from "@/types/domain";
import {
  generateProductCsvTemplate,
  parseAndValidateProductCsv,
  ParsedCsvProductRow,
} from "@/lib/products/csv";

interface CsvImportModalProps {
  businessId: string;
  defaultIndustry: IndustryType;
  onClose: () => void;
  onImported: () => void;
}

export function CsvImportModal({
  businessId,
  defaultIndustry,
  onClose,
  onImported,
}: CsvImportModalProps) {
  const { toast } = useToast();
  const [industry, setIndustry] = useState<IndustryType>(defaultIndustry);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedCsvProductRow[]>([]);
  const [importing, setImporting] = useState(false);

  const validRows = rows.filter((r) => r.errors.length === 0);
  const errorRows = rows.filter((r) => r.errors.length > 0);

  const handleDownloadTemplate = () => {
    const csv = generateProductCsvTemplate(industry);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `quotepilot-${industry}-products-template.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setHeaderError("Please upload a valid .csv file.");
      setRows([]);
      return;
    }

    const text = await file.text();
    const parsed = parseAndValidateProductCsv(text, industry);
    setHeaderError(parsed.headerError);
    setRows(parsed.rows);
    e.target.value = "";
  };

  const handleConfirmImport = async () => {
    if (validRows.length === 0 || errorRows.length > 0) return;
    setImporting(true);
    try {
      const supabase = createClient();
      const payload = validRows.map((r) => ({
        business_id: businessId,
        name: r.name,
        sku: r.sku,
        industry,
        category: r.category,
        brand: r.brand,
        unit: r.unit,
        moq: r.moq,
        base_wholesale_price: r.base_wholesale_price,
        stock_quantity: r.stock_quantity,
        gst_rate: r.gst_rate,
        hsn_code: r.hsn_code,
        description: r.description,
        status: r.status,
      }));

      const { error } = await supabase.from("products").insert(payload);
      if (error) {
        toast({
          title: "CSV import failed",
          description: error.message,
          variant: "error",
        });
        return;
      }

      toast({
        title: "Import complete",
        description: `Imported ${validRows.length} product(s) successfully.`,
        variant: "success",
      });
      onImported();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Import Products via CSV
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2.5">
              <label className="text-xs font-medium text-slate-700">
                Target Industry:
              </label>
              <select
                value={industry}
                onChange={(e) => {
                  setIndustry(e.target.value as IndustryType);
                  setRows([]);
                  setHeaderError(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
              >
                {(Object.keys(INDUSTRY_LABELS) as IndustryType[]).map((key) => (
                  <option key={key} value={key}>
                    {INDUSTRY_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Template</span>
              </button>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {headerError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{headerError}</span>
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">
                  Preview: {rows.length} row(s) parsed ({validRows.length} valid,{" "}
                  {errorRows.length} with errors)
                </span>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Row</th>
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium">SKU</th>
                      <th className="px-3 py-2 font-medium">Category</th>
                      <th className="px-3 py-2 font-medium">MOQ</th>
                      <th className="px-3 py-2 font-medium">Price</th>
                      <th className="px-3 py-2 font-medium">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr
                        key={r.rowNumber}
                        className={r.errors.length > 0 ? "bg-rose-50/60" : ""}
                      >
                        <td className="px-3 py-2 text-slate-500">
                          {r.rowNumber}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {r.name || "-"}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600">
                          {r.sku || "-"}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {r.category || "-"}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{r.moq}</td>
                        <td className="px-3 py-2 text-slate-900">
                          INR {r.base_wholesale_price}
                        </td>
                        <td className="px-3 py-2">
                          {r.errors.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Valid
                            </span>
                          ) : (
                            <span className="text-rose-700">
                              {r.errors.join("; ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0 || errorRows.length > 0}
            onClick={handleConfirmImport}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {importing
              ? "Importing..."
              : `Confirm Import (${validRows.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
