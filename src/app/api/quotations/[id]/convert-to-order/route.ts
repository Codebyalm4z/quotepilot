import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { convertQuotationToOrder } from "@/lib/orders/service";
import type { OrderPriority } from "@/types/domain";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: {
    expected_delivery_date?: string | null;
    priority?: OrderPriority;
    notes?: string | null;
    internal_notes?: string | null;
  } = {};

  try {
    body = (await request.json()) as typeof body;
  } catch {
    // Optional JSON body
  }

  const supabase = await createClient();
  const res = await convertQuotationToOrder(
    supabase,
    workspace.business.id,
    id,
    body
  );

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Failed to convert quotation to order." },
      { status: 400 }
    );
  }

  return NextResponse.json(res.data, {
    status: res.data.alreadyExisted ? 200 : 201,
  });
}
