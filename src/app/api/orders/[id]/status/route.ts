import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { updateOrderStatus } from "@/lib/orders/service";
import type { OrderDbStatus } from "@/types/domain";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: { status?: OrderDbStatus; note?: string };
  try {
    body = (await request.json()) as { status?: OrderDbStatus; note?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body.status) {
    return NextResponse.json(
      { error: "Target status is required." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const res = await updateOrderStatus(
    supabase,
    workspace.business.id,
    id,
    workspace.user.id,
    body.status,
    body.note
  );

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Failed to update order status." },
      { status: 400 }
    );
  }

  return NextResponse.json(res.data);
}
