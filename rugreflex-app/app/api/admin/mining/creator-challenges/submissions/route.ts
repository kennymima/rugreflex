import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function requireMiningAdmin() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const admin = await createAdminClient();
  const { data: adminUser } = await admin
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .eq("active", true)
    .eq("role", "admin")
    .maybeSingle();

  if (!adminUser) {
    return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return { supabase, admin, userId: user.id };
}

export async function GET(request: Request) {
  const auth = await requireMiningAdmin();
  if ("response" in auth) return auth.response;

  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "pending";

  let query = auth.admin
    .from("mining_creator_submissions")
    .select("*")
    .order("submitted_at", { ascending: false });

  if (status !== "all") {
    if (!["pending", "approved", "rejected"].includes(status)) {
      return NextResponse.json({ error: "Invalid status filter." }, { status: 400 });
    }
    query = query.eq("status", status);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const submissions = data ?? [];
  const challengeIds = [...new Set(submissions.map((item) => item.challenge_id))];

  const { data: challenges, error: challengeError } = challengeIds.length
    ? await auth.admin
        .from("mining_creator_challenges")
        .select("id, title, reward_points")
        .in("id", challengeIds)
    : { data: [], error: null };

  if (challengeError) {
    return NextResponse.json({ error: challengeError.message }, { status: 500 });
  }

  const challengeMap = new Map(
    (challenges ?? []).map((challenge) => [challenge.id, challenge])
  );

  return NextResponse.json({
    submissions: submissions.map((submission) => ({
      ...submission,
      challenge: challengeMap.get(submission.challenge_id) ?? null,
    })),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireMiningAdmin();
  if ("response" in auth) return auth.response;

  let body: {
    submissionId?: string;
    decision?: string;
    reason?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const submissionId = String(body.submissionId ?? "");
  const decision = String(body.decision ?? "");
  const reason = String(body.reason ?? "").trim();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(submissionId)) {
    return NextResponse.json({ error: "A valid submission ID is required." }, { status: 400 });
  }

  if (!["approved", "rejected"].includes(decision)) {
    return NextResponse.json({ error: "Decision must be approved or rejected." }, { status: 400 });
  }

  if (decision === "rejected" && !reason) {
    return NextResponse.json({ error: "A rejection reason is required." }, { status: 400 });
  }

  if (reason.length > 1000) {
    return NextResponse.json({ error: "Review reason cannot exceed 1000 characters." }, { status: 400 });
  }

  // Use the authenticated client: the database function verifies auth.uid()
  // and independently checks that this user is an active Mining admin.
  const { data, error } = await auth.supabase.rpc(
    "review_mining_creator_submission",
    {
      p_submission_id: submissionId,
      p_decision: decision,
      p_reason: reason || null,
    }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ result: data });
}
