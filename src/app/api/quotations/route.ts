import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import {
  createQuotation,
  getQuotations,
  QuotationWriteInput,
} from "@/lib/quotations/service";
import type { QuotationDbStatus } from "@/types/domain";

export async function GET(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") ?? "";
  const status = (searchParams.get("status") ?? "all") as "all" | QuotationDbStatus;
  const dateFrom = searchParams.get("dateFrom") ?? "";
  const dateTo = searchParams.get("dateTo") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") ?? "10") || 10));

  const supabase = await createClient();
  const res = await getQuotations(supabase, workspace.business.id, {
    search,
    status,
    dateFrom,
    dateTo,
    page,
    pageSize,
  });

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Failed to load quotations." },
      { status: 400 }
    );
  }

  return NextResponse.json(res.data);
}

export async function POST(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: QuotationWriteInput & { enquiry_id?: string | null };
  try {
    body = (await request.json()) as QuotationWriteInput & {
      enquiry_id?: string | null;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const supabase = await createClient();

  // Prevent duplicate quotation creation from an already-converted enquiry
  if (body.enquiry_id) {
    const { data: enquiry } = await supabase
      .from("enquiries")
      .select("id, processing_status, quotation_id")
      .eq("id", body.enquiry_id)
      .eq("business_id", workspace.business.id)
      .maybeSingle();

    if (!enquiry) {
      return NextResponse.json(
        { error: "Source enquiry not found in this business." },
        { status: 400 }
      );
    }
    if (enquiry.processing_status === "converted" && enquiry.quotation_id) {
      return NextResponse.json(
        {
          error:
            "This enquiry has already been converted into a quotation draft.",
        },
        { status: 409 }
      );
    }
  }

  const res = await createQuotation(
    supabase,
    workspace.business,
    workspace.user.id,
    body
  );

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Failed to create quotation." },
      { status: 400 }
    );
  }

  if (body.enquiry_id) {
    await supabase
      .from("enquiries")
      .update({
        quotation_id: res.data.id,
        processing_status: "converted",
      })
      .eq("id", body.enquiry_id)
      .eq("business_id", workspace.business.id);
  }

  return NextResponse.json(res.data, { status: 201 });
}
