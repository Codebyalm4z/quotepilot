import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CustomerActivityRecord,
  CustomerRecord,
  CustomerStatus,
  CustomerType,
} from "@/types/domain";
import {
  CustomerFormInput,
  getCustomerDisplayName,
  validateAndNormalizeCustomerInput,
} from "./validation";

export interface GetCustomersParams {
  search?: string;
  customerType?: "all" | CustomerType;
  status?: "all" | CustomerStatus;
  page?: number;
  pageSize?: number;
}

export interface ServiceResult<T> {
  data: T | null;
  error: string | null;
}

export async function getCustomers(
  supabase: SupabaseClient,
  businessId: string,
  params: GetCustomersParams = {}
): Promise<ServiceResult<{ items: CustomerRecord[]; totalCount: number }>> {
  const {
    search = "",
    customerType = "all",
    status = "all",
    page = 1,
    pageSize = 10,
  } = params;

  let query = supabase
    .from("customers")
    .select("*", { count: "exact" })
    .eq("business_id", businessId)
    .order("created_at", { ascending: false });

  if (customerType !== "all") {
    query = query.eq("customer_type", customerType);
  }
  if (status !== "all") {
    query = query.eq("status", status);
  }
  if (search.trim()) {
    const term = search.trim();
    query = query.or(
      `company_name.ilike.%${term}%,contact_person.ilike.%${term}%,first_name.ilike.%${term}%,last_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%,customer_code.ilike.%${term}%`
    );
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data, count, error } = await query.range(from, to);

  if (error) {
    return { data: null, error: error.message };
  }

  return {
    data: {
      items: (data as CustomerRecord[]) ?? [],
      totalCount: count ?? 0,
    },
    error: null,
  };
}

export async function getCustomerById(
  supabase: SupabaseClient,
  businessId: string,
  customerId: string
): Promise<ServiceResult<CustomerRecord>> {
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("id", customerId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }
  if (!data) {
    return { data: null, error: "Customer not found." };
  }

  return { data: data as CustomerRecord, error: null };
}

export async function createCustomer(
  supabase: SupabaseClient,
  businessId: string,
  input: CustomerFormInput
): Promise<ServiceResult<CustomerRecord>> {
  const validated = validateAndNormalizeCustomerInput(input);
  if (validated.error || !validated.data) {
    return { data: null, error: validated.error ?? "Invalid customer data." };
  }

  const payload = validated.data;
  const { data, error } = await supabase
    .from("customers")
    .insert({
      ...payload,
      business_id: businessId,
      // Pass empty string if omitted so DB trigger assigns atomic CUST-XXXX code
      customer_code: payload.customer_code || "",
    })
    .select("*")
    .single();

  if (error || !data) {
    return {
      data: null,
      error: error?.message ?? "Failed to create customer.",
    };
  }

  const created = data as CustomerRecord;

  await supabase.from("customer_activity").insert({
    business_id: businessId,
    customer_id: created.id,
    activity_type: "customer_created",
    description: `Customer ${getCustomerDisplayName(created)} (${created.customer_code}) added.`,
    metadata: {
      customer_type: created.customer_type,
      customer_code: created.customer_code,
    },
  });

  return { data: created, error: null };
}

export async function updateCustomer(
  supabase: SupabaseClient,
  businessId: string,
  customerId: string,
  input: CustomerFormInput
): Promise<ServiceResult<CustomerRecord>> {
  const validated = validateAndNormalizeCustomerInput(input);
  if (validated.error || !validated.data) {
    return { data: null, error: validated.error ?? "Invalid customer data." };
  }

  const { customer_code: _ignoredCode, ...updatable } = validated.data;
  void _ignoredCode;

  const { data, error } = await supabase
    .from("customers")
    .update(updatable)
    .eq("id", customerId)
    .eq("business_id", businessId)
    .select("*")
    .single();

  if (error || !data) {
    return {
      data: null,
      error: error?.message ?? "Failed to update customer.",
    };
  }

  const updated = data as CustomerRecord;

  await supabase.from("customer_activity").insert({
    business_id: businessId,
    customer_id: updated.id,
    activity_type: "customer_updated",
    description: `Customer profile updated for ${getCustomerDisplayName(updated)}.`,
    metadata: {
      discount_percentage: updated.customer_discount_percentage,
      payment_terms: updated.payment_terms,
      status: updated.status,
    },
  });

  return { data: updated, error: null };
}

export async function updateCustomerStatus(
  supabase: SupabaseClient,
  businessId: string,
  customerId: string,
  status: CustomerStatus
): Promise<ServiceResult<CustomerRecord>> {
  const { data, error } = await supabase
    .from("customers")
    .update({ status })
    .eq("id", customerId)
    .eq("business_id", businessId)
    .select("*")
    .single();

  if (error || !data) {
    return {
      data: null,
      error: error?.message ?? "Failed to update customer status.",
    };
  }

  await supabase.from("customer_activity").insert({
    business_id: businessId,
    customer_id: customerId,
    activity_type: "status_changed",
    description: `Customer status changed to ${status}.`,
    metadata: { status },
  });

  return { data: data as CustomerRecord, error: null };
}

export async function deleteCustomer(
  supabase: SupabaseClient,
  businessId: string,
  customerId: string
): Promise<ServiceResult<boolean>> {
  const { error } = await supabase
    .from("customers")
    .delete()
    .eq("id", customerId)
    .eq("business_id", businessId);

  if (error) {
    if (error.code === "23503") {
      return {
        data: null,
        error:
          "Cannot delete customer because linked quotations or orders exist. Set status to Inactive instead.",
      };
    }
    return { data: null, error: error.message };
  }

  return { data: true, error: null };
}

export async function getCustomerActivity(
  supabase: SupabaseClient,
  businessId: string,
  customerId: string
): Promise<ServiceResult<CustomerActivityRecord[]>> {
  const { data, error } = await supabase
    .from("customer_activity")
    .select("*")
    .eq("business_id", businessId)
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return { data: null, error: error.message };
  }

  return { data: (data as CustomerActivityRecord[]) ?? [], error: null };
}
