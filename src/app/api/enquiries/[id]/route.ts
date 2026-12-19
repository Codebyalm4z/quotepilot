import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import {
  deleteEnquiry,
  getEnquiryById,
  updateEnquiryReview,
} from "@/lib/ai/service";
import type { ExtractedEnquiryData, MatchedEnquiryItem } from "@/lib/ai/types";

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
  const res = await getEnquiryById(supabase, workspace.business.id, id);

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Enquiry not found." },
      { status: res.statusCode ?? 404 }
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
  let body: {
    customer_id?: string | null;
    extracted_data?: ExtractedEnquiryData;
    matched_products?: MatchedEnquiryItem[];
    rematch?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const res = await updateEnquiryReview(
    supabase,
    workspace.business,
    id,
    body
  );

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Failed to update enquiry." },
      { status: res.statusCode ?? 400 }
    );
  }

  return NextResponse.json(res.data);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = await createClient();
  const res = await deleteEnquiry(supabase, workspace.business.id, id);

  if (res.error) {
    return NextResponse.json(
      { error: res.error },
      { status: res.statusCode ?? 400 }
    );
  }

  return NextResponse.json({ deleted: true });
}
