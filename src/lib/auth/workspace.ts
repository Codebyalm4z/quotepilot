import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { IndustryType } from "@/types/domain";

export interface BusinessRecord {
  id: string;
  name: string;
  industry: IndustryType;
  gstin: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  logo_url: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  bank_branch: string | null;
}

export interface BusinessSettingsRecord {
  id: string;
  business_id: string;
  default_gst_rate: number;
  default_tax_mode: "cgst_sgst" | "igst";
  quotation_prefix: string;
  order_prefix: string;
  quotation_validity_days: number;
  default_terms: string | null;
  quotation_footer_note: string | null;
}

export interface WorkspaceContext {
  user: {
    id: string;
    email: string | null;
  };
  profile: {
    id: string;
    full_name: string | null;
    email: string | null;
    phone: string | null;
    default_business_id: string | null;
  } | null;
  business: BusinessRecord | null;
  settings: BusinessSettingsRecord | null;
  role: "owner" | "admin" | "staff" | null;
}

export async function getAuthenticatedWorkspace(): Promise<WorkspaceContext | null> {
  await io();
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, default_business_id")
    .eq("id", user.id)
    .maybeSingle();

  let targetBusinessId = profile?.default_business_id ?? null;
  let role: "owner" | "admin" | "staff" | null = null;

  if (targetBusinessId) {
    const { data: membership } = await supabase
      .from("business_memberships")
      .select("business_id, role, status")
      .eq("user_id", user.id)
      .eq("business_id", targetBusinessId)
      .eq("status", "active")
      .maybeSingle();

    if (membership) {
      role = membership.role as "owner" | "admin" | "staff";
    } else {
      targetBusinessId = null;
    }
  }

  if (!targetBusinessId) {
    const { data: firstMembership } = await supabase
      .from("business_memberships")
      .select("business_id, role")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (firstMembership) {
      targetBusinessId = firstMembership.business_id;
      role = firstMembership.role as "owner" | "admin" | "staff";
    }
  }

  if (!targetBusinessId) {
    return {
      user: { id: user.id, email: user.email ?? null },
      profile: profile ?? null,
      business: null,
      settings: null,
      role: null,
    };
  }

  const [{ data: business }, { data: settings }] = await Promise.all([
    supabase
      .from("businesses")
      .select(
        "id, name, industry, gstin, phone, email, address, city, state, pincode, logo_url, bank_name, bank_account_number, bank_ifsc, bank_branch"
      )
      .eq("id", targetBusinessId)
      .maybeSingle(),
    supabase
      .from("business_settings")
      .select(
        "id, business_id, default_gst_rate, default_tax_mode, quotation_prefix, order_prefix, quotation_validity_days, default_terms, quotation_footer_note"
      )
      .eq("business_id", targetBusinessId)
      .maybeSingle(),
  ]);

  return {
    user: { id: user.id, email: user.email ?? null },
    profile: profile ?? null,
    business: (business as BusinessRecord | null) ?? null,
    settings: (settings as BusinessSettingsRecord | null) ?? null,
    role,
  };
}
