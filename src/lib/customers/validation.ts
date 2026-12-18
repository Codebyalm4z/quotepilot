import {
  CustomerRecord,
  CustomerStatus,
  CustomerType,
  PAYMENT_TERMS_LABELS,
  PaymentTerms,
} from "@/types/domain";

export interface CustomerFormInput {
  customer_type: CustomerType;
  customer_code?: string | null;
  company_name?: string | null;
  contact_person?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone: string;
  alternate_phone?: string | null;
  gstin?: string | null;
  pan_number?: string | null;
  billing_address_line_1?: string | null;
  billing_address_line_2?: string | null;
  billing_city?: string | null;
  billing_state?: string | null;
  billing_pincode?: string | null;
  billing_country?: string | null;
  shipping_address_line_1?: string | null;
  shipping_address_line_2?: string | null;
  shipping_city?: string | null;
  shipping_state?: string | null;
  shipping_pincode?: string | null;
  shipping_country?: string | null;
  shipping_same_as_billing: boolean;
  customer_discount_percentage: number;
  payment_terms: PaymentTerms;
  custom_payment_days?: number | null;
  notes?: string | null;
  status: CustomerStatus;
}

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const PINCODE_REGEX = /^[1-9][0-9]{5}$/;

export function stripIndianPhonePrefix(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(phone: string): boolean {
  const local = stripIndianPhonePrefix(phone);
  return INDIAN_MOBILE_REGEX.test(local);
}

export function normalizeIndianPhone(phone: string): string {
  const local = stripIndianPhonePrefix(phone);
  if (INDIAN_MOBILE_REGEX.test(local)) {
    return `+91${local}`;
  }
  return phone.trim();
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function normalizeGstin(gstin: string): string {
  return gstin.trim().toUpperCase();
}

/**
 * Validates Indian GSTIN syntax only (15-character format).
 * Format validation does not verify that a GSTIN is registered or active with GSTN.
 */
export function isValidGstinFormat(gstin: string): boolean {
  return GSTIN_REGEX.test(normalizeGstin(gstin));
}

export function normalizePan(pan: string): string {
  return pan.trim().toUpperCase();
}

export function isValidPanFormat(pan: string): boolean {
  return PAN_REGEX.test(normalizePan(pan));
}

export function isValidIndianPincode(pincode: string): boolean {
  return PINCODE_REGEX.test(pincode.trim());
}

export function validateCustomerDiscount(discount: number): boolean {
  return Number.isFinite(discount) && discount >= 0 && discount <= 100;
}

export function validatePaymentTerms(
  terms: PaymentTerms,
  customDays?: number | null
): string | null {
  const validTerms: PaymentTerms[] = [
    "advance",
    "7_days",
    "15_days",
    "30_days",
    "custom",
  ];
  if (!validTerms.includes(terms)) {
    return "Invalid payment terms selected.";
  }
  if (terms === "custom") {
    if (
      customDays === undefined ||
      customDays === null ||
      !Number.isInteger(customDays) ||
      customDays < 1 ||
      customDays > 365
    ) {
      return "Custom payment days must be an integer between 1 and 365.";
    }
  }
  return null;
}

export function validateAndNormalizeCustomerInput(
  input: CustomerFormInput
): { error: string | null; data: CustomerFormInput | null } {
  const phone = input.phone?.trim() ?? "";
  if (!phone) {
    return { error: "Mobile number is required.", data: null };
  }
  if (!isValidIndianMobile(phone)) {
    return {
      error: "Enter a valid 10-digit Indian mobile number (starting with 6-9).",
      data: null,
    };
  }

  const altPhone = input.alternate_phone?.trim() ?? "";
  if (altPhone && !isValidIndianMobile(altPhone)) {
    return {
      error: "Alternate phone must be a valid 10-digit Indian mobile number.",
      data: null,
    };
  }

  if (input.customer_type === "business") {
    if (!input.company_name?.trim()) {
      return {
        error: "Company name is required for business customers.",
        data: null,
      };
    }
  } else {
    if (!input.first_name?.trim()) {
      return {
        error: "First name is required for individual customers.",
        data: null,
      };
    }
  }

  const email = input.email?.trim() ?? "";
  if (email && !isValidEmail(email)) {
    return { error: "Enter a valid email address.", data: null };
  }

  const gstin = input.gstin ? normalizeGstin(input.gstin) : "";
  if (gstin && !isValidGstinFormat(gstin)) {
    return {
      error: "GSTIN must match the 15-character Indian GSTIN format (e.g. 27AABCU9603R1ZM).",
      data: null,
    };
  }

  const pan = input.pan_number ? normalizePan(input.pan_number) : "";
  if (pan && !isValidPanFormat(pan)) {
    return {
      error: "PAN must match the 10-character format (e.g. AABCU9603R).",
      data: null,
    };
  }

  const billingPin = input.billing_pincode?.trim() ?? "";
  if (billingPin && !isValidIndianPincode(billingPin)) {
    return {
      error: "Billing PIN code must be a valid 6-digit Indian PIN code.",
      data: null,
    };
  }

  const shippingPin = input.shipping_pincode?.trim() ?? "";
  if (!input.shipping_same_as_billing && shippingPin && !isValidIndianPincode(shippingPin)) {
    return {
      error: "Shipping PIN code must be a valid 6-digit Indian PIN code.",
      data: null,
    };
  }

  if (!validateCustomerDiscount(input.customer_discount_percentage)) {
    return {
      error: "Customer discount must be between 0% and 100%.",
      data: null,
    };
  }

  const termsError = validatePaymentTerms(
    input.payment_terms,
    input.custom_payment_days
  );
  if (termsError) {
    return { error: termsError, data: null };
  }

  const billingCountry = input.billing_country?.trim() || "India";
  const shippingSame = Boolean(input.shipping_same_as_billing);

  return {
    error: null,
    data: {
      customer_type: input.customer_type,
      customer_code: input.customer_code?.trim() || null,
      company_name:
        input.customer_type === "business"
          ? input.company_name?.trim() || null
          : null,
      contact_person: input.contact_person?.trim() || null,
      first_name: input.first_name?.trim() || null,
      last_name: input.last_name?.trim() || null,
      email: email || null,
      phone: normalizeIndianPhone(phone),
      alternate_phone: altPhone ? normalizeIndianPhone(altPhone) : null,
      gstin: gstin || null,
      pan_number: pan || null,
      billing_address_line_1: input.billing_address_line_1?.trim() || null,
      billing_address_line_2: input.billing_address_line_2?.trim() || null,
      billing_city: input.billing_city?.trim() || null,
      billing_state: input.billing_state?.trim() || null,
      billing_pincode: billingPin || null,
      billing_country: billingCountry,
      shipping_address_line_1: shippingSame
        ? input.billing_address_line_1?.trim() || null
        : input.shipping_address_line_1?.trim() || null,
      shipping_address_line_2: shippingSame
        ? input.billing_address_line_2?.trim() || null
        : input.shipping_address_line_2?.trim() || null,
      shipping_city: shippingSame
        ? input.billing_city?.trim() || null
        : input.shipping_city?.trim() || null,
      shipping_state: shippingSame
        ? input.billing_state?.trim() || null
        : input.shipping_state?.trim() || null,
      shipping_pincode: shippingSame
        ? billingPin || null
        : shippingPin || null,
      shipping_country: shippingSame
        ? billingCountry
        : input.shipping_country?.trim() || "India",
      shipping_same_as_billing: shippingSame,
      customer_discount_percentage: Number(
        input.customer_discount_percentage.toFixed(2)
      ),
      payment_terms: input.payment_terms,
      custom_payment_days:
        input.payment_terms === "custom" ? input.custom_payment_days ?? null : null,
      notes: input.notes?.trim() || null,
      status: input.status,
    },
  };
}

export function getCustomerDisplayName(
  customer: Pick<
    CustomerRecord,
    "customer_type" | "company_name" | "first_name" | "last_name" | "contact_person"
  >
): string {
  if (customer.customer_type === "business" && customer.company_name) {
    return customer.company_name;
  }
  const fullName = [customer.first_name, customer.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return fullName || customer.contact_person || customer.company_name || "Unnamed Customer";
}

export function formatPaymentTerms(
  terms: PaymentTerms,
  customDays?: number | null
): string {
  if (terms === "custom" && customDays) {
    return `Net ${customDays} Days`;
  }
  return PAYMENT_TERMS_LABELS[terms] ?? terms;
}
