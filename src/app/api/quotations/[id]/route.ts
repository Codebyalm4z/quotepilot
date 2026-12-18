import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import {
  deleteDraftQuotation,
  duplicateQuotation,
  getQuotationById,
  QuotationWriteInput,
  updateDraftQuotation,
  updateQuotationStatus,
} from "@/lib/quotations/service";
import type { QuotationDbStatus } from "@/types/domain";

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
  const res = await getQuotationById(supabase, workspace.business.id, id);

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Quotation not found." },
      { status: 404 }
    );
  }

  return NextResponse.json(res.data);
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: QuotationWriteInput;
  try {
    body = (await request.json()) as QuotationWriteInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const supabase = await createClient();
  const res = await updateDraftQuotation(
    supabase,
    workspace.business,
    id,
    body
  );

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Failed to update draft quotation." },
      { status: 400 }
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
  let body: { action?: string; status?: QuotationDbStatus; note?: string };
  try {
    body = (await request.json()) as {
      action?: string;
      status?: QuotationDbStatus;
      note?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const supabase = await createClient();

  if (body.action === "duplicate") {
    const dupRes = await duplicateQuotation(
      supabase,
      workspace.business.id,
      id,
      workspace.user.id
    );
    if (dupRes.error || !dupRes.data) {
      return NextResponse.json(
        { error: dupRes.error ?? "Failed to duplicate quotation." },
        { status: 400 }
      );
    }
    return NextResponse.json(dupRes.data, { status: 201 });
  }

  if (!body.status) {
    return NextResponse.json(
      { error: "Target status is required." },
      { status: 400 }
    );
  }

  const statusRes = await updateQuotationStatus(
    supabase,
    workspace.business.id,
    id,
    workspace.user.id,
    body.status,
    body.note
  );

  if (statusRes.error || !statusRes.data) {
    return NextResponse.json(
      { error: statusRes.error ?? "Failed to update quotation status." },
      { status: 400 }
    );
  }

  return NextResponse.json(statusRes.data);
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
  const res = await deleteDraftQuotation(supabase, workspace.business.id, id);

  if (res.error) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }

  return NextResponse.json({ deleted: true });
}
