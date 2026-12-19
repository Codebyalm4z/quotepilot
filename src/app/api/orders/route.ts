import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import {
  createManualOrder,
  getOrders,
  OrderCreateInput,
} from "@/lib/orders/service";
import type { OrderDbStatus, OrderPriority } from "@/types/domain";

export async function GET(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") ?? "";
  const status = (searchParams.get("status") ?? "all") as "all" | OrderDbStatus;
  const priority = (searchParams.get("priority") ?? "all") as
    | "all"
    | OrderPriority;
  const dateFrom = searchParams.get("dateFrom") ?? "";
  const dateTo = searchParams.get("dateTo") ?? "";
  const sort = (searchParams.get("sort") ?? "newest") as
    | "newest"
    | "oldest"
    | "highest_value";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(
    50,
    Math.max(1, Number(searchParams.get("pageSize") ?? "10") || 10)
  );

  const supabase = await createClient();
  const [listRes, summaryRes] = await Promise.all([
    getOrders(supabase, workspace.business.id, {
      search,
      status,
      priority,
      dateFrom,
      dateTo,
      sort,
      page,
      pageSize,
    }),
    supabase
      .from("orders")
      .select("status, grand_total")
      .eq("business_id", workspace.business.id),
  ]);

  if (listRes.error || !listRes.data) {
    return NextResponse.json(
      { error: listRes.error ?? "Failed to load orders." },
      { status: 400 }
    );
  }

  const allOrders = summaryRes.data ?? [];
  const summary = {
    totalOrders: allOrders.length,
    pendingOrders: allOrders.filter((o) => o.status === "pending").length,
    processingOrders: allOrders.filter((o) => o.status === "processing").length,
    dispatchedOrders: allOrders.filter((o) => o.status === "dispatched").length,
    deliveredOrders: allOrders.filter((o) => o.status === "delivered").length,
    totalOrderValue: allOrders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + Number(o.grand_total || 0), 0),
  };

  return NextResponse.json({
    ...listRes.data,
    summary,
  });
}

export async function POST(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: OrderCreateInput;
  try {
    body = (await request.json()) as OrderCreateInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const supabase = await createClient();
  const res = await createManualOrder(
    supabase,
    workspace.business,
    workspace.user.id,
    body
  );

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Failed to create order." },
      { status: 400 }
    );
  }

  return NextResponse.json(res.data, { status: 201 });
}
