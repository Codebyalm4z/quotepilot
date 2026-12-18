"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, ReceiptIndianRupee, FileCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  BusinessRecord,
  BusinessSettingsRecord,
} from "@/lib/auth/workspace";
import { INDUSTRY_LABELS, IndustryType } from "@/types/domain";

interface SettingsFormProps {
  business: BusinessRecord;
  settings: BusinessSettingsRecord | null;
  canEdit: boolean;
}

export function SettingsForm({
  business,
  settings,
  canEdit,
}: SettingsFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState(business.name);
  const [industry, setIndustry] = useState<IndustryType>(business.industry);
  const [gstin, setGstin] = useState(business.gstin ?? "");
  const [phone, setPhone] = useState(business.phone ?? "");
  const [email, setEmail] = useState(business.email ?? "");
  const [address, setAddress] = useState(business.address ?? "");
  const [city, setCity] = useState(business.city ?? "");
  const [state, setState] = useState(business.state ?? "");
  const [pincode, setPincode] = useState(business.pincode ?? "");
  const [bankName, setBankName] = useState(business.bank_name ?? "");
  const [bankAccountNumber, setBankAccountNumber] = useState(
    business.bank_account_number ?? ""
  );
  const [bankIfsc, setBankIfsc] = useState(business.bank_ifsc ?? "");

  const [defaultGstRate, setDefaultGstRate] = useState(
    String(settings?.default_gst_rate ?? 18)
  );
  const [defaultTaxMode, setDefaultTaxMode] = useState<"cgst_sgst" | "igst">(
    settings?.default_tax_mode ?? "cgst_sgst"
  );
  const [defaultTerms, setDefaultTerms] = useState(
    settings?.default_terms ?? ""
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

    setSaving(true);
    try {
      const supabase = createClient();

      const { error: bizError } = await supabase
        .from("businesses")
        .update({
          name: name.trim(),
          industry,
          gstin: gstin.trim() || null,
          phone: phone.trim() || null,
          email: email.trim() || null,
          address: address.trim() || null,
          city: city.trim() || null,
          state: state.trim() || null,
          pincode: pincode.trim() || null,
          bank_name: bankName.trim() || null,
          bank_account_number: bankAccountNumber.trim() || null,
          bank_ifsc: bankIfsc.trim() || null,
        })
        .eq("id", business.id);

      if (bizError) {
        toast({
          title: "Failed to save business profile",
          description: bizError.message,
          variant: "error",
        });
        return;
      }

      const { error: settingsError } = await supabase
        .from("business_settings")
        .upsert(
          {
            business_id: business.id,
            default_gst_rate: Number(defaultGstRate),
            default_tax_mode: defaultTaxMode,
            default_terms: defaultTerms.trim() || null,
          },
          { onConflict: "business_id" }
        );

      if (settingsError) {
        toast({
          title: "Failed to save GST settings",
          description: settingsError.message,
          variant: "error",
        });
        return;
      }

      toast({
        title: "Settings updated",
        description: "Your business profile and GST defaults have been saved.",
        variant: "success",
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl">
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Building2 className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Business Profile
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Business Name
            </label>
            <input
              type="text"
              required
              disabled={!canEdit}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Industry
            </label>
            <select
              disabled={!canEdit}
              value={industry}
              onChange={(e) => setIndustry(e.target.value as IndustryType)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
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
              GSTIN
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="27AABCU9603R1ZM"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Phone
            </label>
            <input
              type="tel"
              disabled={!canEdit}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Email
            </label>
            <input
              type="email"
              disabled={!canEdit}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Address
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              City
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              State
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={state}
              onChange={(e) => setState(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Pincode
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Bank Name
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Bank Account Number
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={bankAccountNumber}
              onChange={(e) => setBankAccountNumber(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Bank IFSC
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={bankIfsc}
              onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <ReceiptIndianRupee className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Default GST Configuration
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Default GST Rate (%)
            </label>
            <select
              disabled={!canEdit}
              value={defaultGstRate}
              onChange={(e) => setDefaultGstRate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            >
              <option value="0">0% (Exempt)</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="28">28%</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Default Tax Mode
            </label>
            <select
              disabled={!canEdit}
              value={defaultTaxMode}
              onChange={(e) =>
                setDefaultTaxMode(e.target.value as "cgst_sgst" | "igst")
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 focus:border-indigo-500 focus:outline-none"
            >
              <option value="cgst_sgst">Intra-State (CGST + SGST)</option>
              <option value="igst">Inter-State (IGST)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <FileCheck className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Quotation Terms & Conditions
          </h2>
        </div>
        <textarea
          rows={4}
          disabled={!canEdit}
          value={defaultTerms}
          onChange={(e) => setDefaultTerms(e.target.value)}
          placeholder="Default payment terms, delivery timeline, and validity notes..."
          className="w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 disabled:bg-slate-50 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {canEdit ? (
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          Only business owners or admins can update workspace settings.
        </p>
      )}
    </form>
  );
}
