"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import {
  CustomerRecord,
  CustomerStatus,
  CustomerType,
  PAYMENT_TERMS_LABELS,
  PaymentTerms,
} from "@/types/domain";
import {
  createCustomer,
  updateCustomer,
} from "@/lib/customers/service";
import { CustomerFormInput } from "@/lib/customers/validation";

interface CustomerFormModalProps {
  businessId: string;
  customer: CustomerRecord | null;
  onClose: () => void;
  onSaved: () => void;
}

export function CustomerFormModal({
  businessId,
  customer,
  onClose,
  onSaved,
}: CustomerFormModalProps) {
  const { toast } = useToast();
  const isEditing = Boolean(customer);

  const [customerType, setCustomerType] = useState<CustomerType>(
    customer?.customer_type ?? "business"
  );
  const [companyName, setCompanyName] = useState(customer?.company_name ?? "");
  const [contactPerson, setContactPerson] = useState(
    customer?.contact_person ?? ""
  );
  const [firstName, setFirstName] = useState(customer?.first_name ?? "");
  const [lastName, setLastName] = useState(customer?.last_name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [alternatePhone, setAlternatePhone] = useState(
    customer?.alternate_phone ?? ""
  );
  const [email, setEmail] = useState(customer?.email ?? "");
  const [gstin, setGstin] = useState(customer?.gstin ?? "");
  const [panNumber, setPanNumber] = useState(customer?.pan_number ?? "");

  const [billingLine1, setBillingLine1] = useState(
    customer?.billing_address_line_1 ?? ""
  );
  const [billingLine2, setBillingLine2] = useState(
    customer?.billing_address_line_2 ?? ""
  );
  const [billingCity, setBillingCity] = useState(customer?.billing_city ?? "");
  const [billingState, setBillingState] = useState(
    customer?.billing_state ?? ""
  );
  const [billingPincode, setBillingPincode] = useState(
    customer?.billing_pincode ?? ""
  );
  const [billingCountry, setBillingCountry] = useState(
    customer?.billing_country ?? "India"
  );

  const [shippingSame, setShippingSame] = useState<boolean>(
    customer?.shipping_same_as_billing ?? true
  );
  const [shippingLine1, setShippingLine1] = useState(
    customer?.shipping_address_line_1 ?? ""
  );
  const [shippingLine2, setShippingLine2] = useState(
    customer?.shipping_address_line_2 ?? ""
  );
  const [shippingCity, setShippingCity] = useState(
    customer?.shipping_city ?? ""
  );
  const [shippingState, setShippingState] = useState(
    customer?.shipping_state ?? ""
  );
  const [shippingPincode, setShippingPincode] = useState(
    customer?.shipping_pincode ?? ""
  );
  const [shippingCountry, setShippingCountry] = useState(
    customer?.shipping_country ?? "India"
  );

  const [discount, setDiscount] = useState(
    String(customer?.customer_discount_percentage ?? 0)
  );
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>(
    customer?.payment_terms ?? "advance"
  );
  const [customDays, setCustomDays] = useState(
    customer?.custom_payment_days ? String(customer.custom_payment_days) : ""
  );
  const [status, setStatus] = useState<CustomerStatus>(
    customer?.status ?? "active"
  );
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const input: CustomerFormInput = {
      customer_type: customerType,
      company_name: companyName,
      contact_person: contactPerson,
      first_name: firstName,
      last_name: lastName,
      phone,
      alternate_phone: alternatePhone,
      email,
      gstin,
      pan_number: panNumber,
      billing_address_line_1: billingLine1,
      billing_address_line_2: billingLine2,
      billing_city: billingCity,
      billing_state: billingState,
      billing_pincode: billingPincode,
      billing_country: billingCountry,
      shipping_address_line_1: shippingLine1,
      shipping_address_line_2: shippingLine2,
      shipping_city: shippingCity,
      shipping_state: shippingState,
      shipping_pincode: shippingPincode,
      shipping_country: shippingCountry,
      shipping_same_as_billing: shippingSame,
      customer_discount_percentage: Number(discount || 0),
      payment_terms: paymentTerms,
      custom_payment_days:
        paymentTerms === "custom" ? Number(customDays || 0) : null,
      notes,
      status,
    };

    setSaving(true);
    try {
      const supabase = createClient();
      const res =
        isEditing && customer
          ? await updateCustomer(supabase, businessId, customer.id, input)
          : await createCustomer(supabase, businessId, input);

      if (res.error || !res.data) {
        setFormError(res.error ?? "Failed to save customer.");
        toast({
          title: "Validation or save error",
          description: res.error ?? "Could not save customer.",
          variant: "error",
        });
        return;
      }

      toast({
        title: isEditing ? "Customer updated" : "Customer added",
        description: `${res.data.customer_code} saved successfully.`,
        variant: "success",
      });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {isEditing ? `Edit Customer (${customer?.customer_code})` : "Add New Customer"}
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
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          {/* Customer Type */}
          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Customer Type
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                {(["business", "individual"] as CustomerType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCustomerType(type)}
                    className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors ${
                      customerType === type
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {customerType === "business" ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Company Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="e.g. Mehta Apparel Distributors"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Contact Person
                    </label>
                    <input
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      placeholder="e.g. Vikram Mehta"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      First Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="e.g. Suresh"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Last Name
                    </label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="e.g. Patel"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Alternate Phone
                </label>
                <input
                  type="tel"
                  value={alternatePhone}
                  onChange={(e) => setAlternatePhone(e.target.value)}
                  placeholder="Optional 10-digit mobile"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="buyer@company.in"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  GSTIN
                </label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="27AABCU9603R1ZM"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  PAN Number (Optional)
                </label>
                <input
                  type="text"
                  value={panNumber}
                  onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                  placeholder="AABCU9603R"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CustomerStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
          </section>

          {/* Billing Address */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Billing Address
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={billingLine1}
                  onChange={(e) => setBillingLine1(e.target.value)}
                  placeholder="Address Line 1"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={billingLine2}
                  onChange={(e) => setBillingLine2(e.target.value)}
                  placeholder="Address Line 2 (Optional)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={billingCity}
                onChange={(e) => setBillingCity(e.target.value)}
                placeholder="City"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={billingState}
                onChange={(e) => setBillingState(e.target.value)}
                placeholder="State"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={billingPincode}
                onChange={(e) => setBillingPincode(e.target.value)}
                placeholder="6-digit PIN Code"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={billingCountry}
                onChange={(e) => setBillingCountry(e.target.value)}
                placeholder="Country"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </section>

          {/* Shipping Address */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Shipping Address
              </h3>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shippingSame}
                  onChange={(e) => setShippingSame(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Shipping same as billing</span>
              </label>
            </div>

            {!shippingSame && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    value={shippingLine1}
                    onChange={(e) => setShippingLine1(e.target.value)}
                    placeholder="Shipping Address Line 1"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    value={shippingLine2}
                    onChange={(e) => setShippingLine2(e.target.value)}
                    placeholder="Shipping Address Line 2 (Optional)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  value={shippingCity}
                  onChange={(e) => setShippingCity(e.target.value)}
                  placeholder="City"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={shippingState}
                  onChange={(e) => setShippingState(e.target.value)}
                  placeholder="State"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={shippingPincode}
                  onChange={(e) => setShippingPincode(e.target.value)}
                  placeholder="6-digit PIN Code"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={shippingCountry}
                  onChange={(e) => setShippingCountry(e.target.value)}
                  placeholder="Country"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}
          </section>

          {/* Commercial Terms */}
          <section className="space-y-4 border-t border-slate-200 pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Wholesale Terms
            </h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Customer Discount (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Payment Terms
                </label>
                <select
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value as PaymentTerms)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {(Object.keys(PAYMENT_TERMS_LABELS) as PaymentTerms[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {PAYMENT_TERMS_LABELS[key]}
                      </option>
                    )
                  )}
                </select>
              </div>
              {paymentTerms === "custom" && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Custom Payment Days *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    required
                    value={customDays}
                    onChange={(e) => setCustomDays(e.target.value)}
                    placeholder="e.g. 45"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Internal Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred transport, dispatch instructions, or credit notes..."
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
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
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : isEditing
                  ? "Save Changes"
                  : "Create Customer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
