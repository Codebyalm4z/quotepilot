import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspace } from "@/lib/auth/workspace";
import { getGeminiConfigStatus } from "@/lib/ai/gemini";
import { checkEnquiryRateLimit } from "@/lib/ai/rateLimit";
import { createAndProcessEnquiry, getEnquiries } from "@/lib/ai/service";
import type { EnquiryStatus } from "@/lib/ai/types";

export async function GET(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") ?? "";
  const status = (searchParams.get("status") ?? "all") as "all" | EnquiryStatus;
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(
    50,
    Math.max(1, Number(searchParams.get("pageSize") ?? "10") || 10)
  );

  const supabase = await createClient();
  const res = await getEnquiries(supabase, workspace.business.id, {
    search,
    status,
    page,
    pageSize,
  });

  if (res.error || !res.data) {
    return NextResponse.json(
      { error: res.error ?? "Failed to load enquiries." },
      { status: res.statusCode ?? 400 }
    );
  }

  return NextResponse.json({
    ...res.data,
    gemini: getGeminiConfigStatus(),
  });
}

export async function POST(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace || !workspace.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rateKey = `${workspace.business.id}:${workspace.user.id}`;
  const rateCheck = checkEnquiryRateLimit(rateKey);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit reached. Please wait ${rateCheck.retryAfterSeconds}s before submitting another enquiry.`,
      },
      { status: 429 }
    );
  }

  let body: {
    original_message?: unknown;
    source?: unknown;
    customer_id?: unknown;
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
  const res = await createAndProcessEnquiry(
    supabase,
    workspace.business,
    workspace.user.id,
    body
  );

  if (res.error && !res.data) {
    return NextResponse.json(
      { error: res.error },
      { status: res.statusCode ?? 400 }
    );
  }

  // If enquiry row was saved with status 'failed' (e.g. Gemini key missing or 429),
  // return both the saved record and error message so the user can review/retry.
  if (res.error && res.data) {
    return NextResponse.json(
      { enquiry: res.data, error: res.error },
      { status: res.statusCode ?? 502 }
    );
  }

  return NextResponse.json(
    { enquiry: res.data },
    { status: res.statusCode ?? 201 }
  );
}
