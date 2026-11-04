import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function requireMiningAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 }
      ),
    };
  }

  const admin = await createAdminClient();

  const { data: adminUser, error: adminError } = await admin
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .eq("active", true)
    .eq("role", "admin")
    .maybeSingle();

  if (adminError || !adminUser) {
    return {
      error: NextResponse.json(
        { success: false, error: "Administrator access required." },
        { status: 403 }
      ),
    };
  }

  return { admin };
}

export async function GET(request: NextRequest) {
  try {
    const result = await requireMiningAdmin();

    if (result.error) return result.error;

    const admin = result.admin!;
    const status = request.nextUrl.searchParams.get("status") || "pending";

    const allowedStatuses = ["pending", "approved", "rejected", "all"];

    if (!allowedStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, error: "Invalid submission status." },
        { status: 400 }
      );
    }

    let query = admin
      .from("mining_submissions")
      .select(`
        id,
        user_id,
        mission_id,
        completion_key,
        evidence_url,
        platform,
        description,
        status,
        submitted_at,
        reviewed_at,
        reviewed_by,
        mining_missions (
          title,
          category,
          reward_points
        )
      `)
      .order("submitted_at", { ascending: false })
      .limit(100);

    if (status !== "all") {
      query = query.eq("status", status);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Mining submissions fetch error:", error);

      return NextResponse.json(
        { success: false, error: "Unable to load mining submissions." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        submissions: data || [],
      },
      {
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    console.error("Mining submissions API error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to process request." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const result = await requireMiningAdmin();

    if (result.error) return result.error;

    const admin = result.admin!;

    const body = await request.json();

    const submissionId =
      typeof body.submissionId === "string"
        ? body.submissionId.trim()
        : "";

    const decision = body.decision;

    const reason =
      typeof body.reason === "string"
        ? body.reason.trim().slice(0, 1000)
        : null;

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(submissionId)) {
      return NextResponse.json(
        { success: false, error: "A valid submission ID is required." },
        { status: 400 }
      );
    }

    if (!["approved", "rejected"].includes(decision)) {
      return NextResponse.json(
        { success: false, error: "Choose approve or reject." },
        { status: 400 }
      );
    }

    const { data, error } = await admin.rpc(
      "review_mining_submission",
      {
        p_submission_id: submissionId,
        p_decision: decision,
        p_reason: reason,
      }
    );

    if (error) {
      console.error("Mining review RPC error:", error);

      return NextResponse.json(
        { success: false, error: "Unable to review this submission." },
        { status: 500 }
      );
    }

    if (!data?.success) {
      return NextResponse.json(
        {
          success: false,
          error: data?.error || "Submission review failed.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      submissionId: data.submissionId,
      status: data.status,
      pointsAwarded: data.pointsAwarded,
    });
  } catch (error) {
    console.error("Mining review API error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to process review." },
      { status: 500 }
    );
  }
}
