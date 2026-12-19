"use client";

import React, { useEffect, useState } from "react";
import { X, Sparkles, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import type { CustomerRecord } from "@/types/domain";
import { getCustomerDisplayName } from "@/lib/customers/validation";
import type { EnquiryRecord, EnquirySource } from "@/lib/ai/types";

interface NewEnquiryModalProps {
  businessId: string;
  geminiConfigured: boolean;
  onClose: () => void;
  onProcessed: (enquiry: EnquiryRecord) => void;
}

const SAMPLE_MESSAGE =
  "Need 200 black shirts, size M and L, cotton material. Also 100 kurtis in blue colour. Deliver in Mumbai.";

export function NewEnquiryModal({
  businessId,
  geminiConfigured,
  onClose,
  onProcessed,
}: NewEnquiryModalProps) {
  const { toast } = useToast();
  const [source, setSource] = useState<EnquirySource>("whatsapp");
  const [customerId, setCustomerId] = useState("");
  const [message, setMessage] = useState("");
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("customers")
        .select("*")
        .eq("business_id", businessId)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(200);
      if (active) {
        setCustomers((data as CustomerRecord[]) ?? []);
      }
    });
    return () => {
      active = false;
    };
  }, [businessId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!message.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source,
          customer_id: customerId || null,
          original_message: message.trim(),
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        const errText = json.error || "Failed to process enquiry.";
        setErrorMsg(errText);
        toast({
          title: "Processing error",
          description: errText,
          variant: "error",
        });
        if (json.enquiry) {
          onProcessed(json.enquiry as EnquiryRecord);
        }
        return;
      }

      toast({
        title: "Enquiry analysed",
        description:
          "Structured requirements extracted and matched against your catalogue.",
        variant: "success",
      });
      onProcessed(json.enquiry as EnquiryRecord);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              New Customer Enquiry
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-5 text-xs"
        >
          {!geminiConfigured && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800">
              Gemini API is not configured yet. Add <code>GEMINI_API_KEY</code>{" "}
              (and optional <code>GEMINI_MODEL</code>) to{" "}
              <code>.env.local</code> on the server to enable AI extraction. You
              can still save this enquiry for manual review.
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-slate-700">
                Enquiry Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as EnquirySource)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="whatsapp">WhatsApp Message (Pasted)</option>
                <option value="email">Email Enquiry (Pasted)</option>
                <option value="manual">Manual Entry</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700">
                Customer (Optional)
              </label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Select later during review</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getCustomerDisplayName(c)} ({c.customer_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="new-enquiry-msg"
                className="font-medium text-slate-700"
              >
                Customer Message *
              </label>
              <button
                type="button"
                onClick={() => setMessage(SAMPLE_MESSAGE)}
                className="font-medium text-indigo-600 hover:text-indigo-700"
              >
                Insert sample enquiry
              </button>
            </div>
            <textarea
              id="new-enquiry-msg"
              required
              rows={7}
              maxLength={5000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder='Paste WhatsApp or email message, e.g. "Need 200 black shirts, size M and L, cotton material. Deliver in Mumbai."'
              className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <p className="mt-1 text-right text-[11px] text-slate-400">
              {message.length} / 5000 characters
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <p className="leading-relaxed">
              Phone numbers, email addresses, GSTINs, and long numeric IDs are
              redacted on the server before calling Gemini. Prices, MOQ, stock,
              and GST are always verified locally from your database.
            </p>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || message.trim().length < 5}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{submitting ? "Analysing..." : "Analyse Enquiry"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
