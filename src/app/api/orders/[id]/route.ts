import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import {
  getOrderById,
  OrderUpdateInput,
  updateOrder,
} from "@/lib/orders/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = await createClient();
  const res = await getOrderById(supabase, workspace.business.id, id);

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Order not found." },
      { status: 404 }
    );
  }

  return NextResponse.json(res.data);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: OrderUpdateInput;
  try {
    body = (await request.json()) as OrderUpdateInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const supabase = await createClient();
  const res = await updateOrder(supabase, workspace.business, id, body);

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Failed to update order." },
      { status: 400 }
    );
  }

  return NextResponse.json(res.data);
}
