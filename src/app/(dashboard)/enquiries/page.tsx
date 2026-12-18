"use client";

import React, { useState } from "react";
import { Sparkles, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";

export default function EnquiriesPage() {
  const { toast } = useToast();
  const [enquiryText, setEnquiryText] = useState("");

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryText.trim()) return;
    toast({
      title: "AI Enquiry Processor ready in Phase 7",
      description:
        "Gemini server-side extraction and catalogue matching will be connected in Phase 7.",
      variant: "info",
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Enquiry Processing"
        description="Paste customer WhatsApp or email enquiries to extract items, match your catalogue, and prepare a draft quotation."
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div>
            <label
              htmlFor="enquiry-input"
              className="block text-xs font-semibold text-slate-800"
            >
              Customer Enquiry Message
            </label>
            <textarea
              id="enquiry-input"
              rows={7}
              value={enquiryText}
              onChange={(e) => setEnquiryText(e.target.value)}
              placeholder='Example: "Need 100 pieces of black XL shirts and 50 pieces of M size shirts. Please send wholesale quotation."'
              className="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                setEnquiryText(
                  "Need 100 pieces of black XL shirts and 50 pieces of M size shirts. Please send wholesale quotation."
                )
              }
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Insert sample enquiry
            </button>
            <button
              type="submit"
              disabled={!enquiryText.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Extract & Match Catalogue</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2 text-slate-900">
            <ShieldAlert className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold">Safety & Pricing Rules</h2>
          </div>
          <ul className="space-y-2.5 text-xs leading-relaxed text-slate-600">
            <li>
              1. AI extracts product names, sizes, colours, quantities, and
              missing details only.
            </li>
            <li>
              2. Prices and stock availability always come from your supplier
              catalogue.
            </li>
            <li>
              3. AI never invents prices, stock, or specifications.
            </li>
            <li>
              4. Every generated quotation remains a Draft until approved by
              your team.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
