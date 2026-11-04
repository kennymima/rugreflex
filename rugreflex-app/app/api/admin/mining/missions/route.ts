import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function requireMiningAdmin() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return { response: NextResponse.json(
      { success: false, error: "Authentication required." },
      { status: 401 }
    ) };
  }

  const admin = await createAdminClient();
  const { data } = await admin
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .eq("active", true)
    .eq("role", "admin")
    .maybeSingle();

  if (!data) {
    return { response: NextResponse.json(
      { success: false, error: "Administrator access required." },
      { status: 403 }
    ) };
  }

  return { admin };
}

function validateMission(body: any) {
  const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const rewardPoints = body.rewardPoints;
  const maxCompletions = body.maxCompletionsPerUser;

  const verificationMode = body.verificationMode ??
    (body.approvalRequired === false ? "automatic" : "manual");
  const verificationProvider = body.verificationProvider ?? "manual";
  const verificationConfig = body.verificationConfig ?? {};

  if (!["automatic", "hybrid", "manual"].includes(verificationMode)) {
    return { error: "Invalid verification mode." };
  }

  if (!["manual", "internal", "telegram", "discord", "x", "other"].includes(verificationProvider)) {
    return { error: "Invalid verification provider." };
  }

  if (
    typeof verificationConfig !== "object" ||
    verificationConfig === null ||
    Array.isArray(verificationConfig)
  ) {
    return { error: "Verification configuration must be an object." };
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return { error: "Use a valid mission slug with lowercase letters, numbers and hyphens." };
  }

  if (!title || title.length > 150) {
    return { error: "Mission title is required and must be 150 characters or fewer." };
  }

  if (!description || description.length > 2000) {
    return { error: "Mission description is required and must be 2000 characters or fewer." };
  }

  if (!category || category.length > 80) {
    return { error: "Mission category is required and must be 80 characters or fewer." };
  }

  if (!Number.isSafeInteger(rewardPoints) || rewardPoints < 1) {
    return { error: "Reward points must be a whole number of 1 or more." };
  }

  if (!Number.isSafeInteger(maxCompletions) || maxCompletions < 1 || maxCompletions > 1000) {
    return { error: "Maximum completions must be between 1 and 1000." };
  }

  if (typeof body.enabled !== "boolean") {
    return { error: "Mission enabled setting must be true or false." };
  }

  return {
    values: {
      slug,
      title,
      description,
      category,
      reward_points: rewardPoints,
      enabled: body.enabled,
      approval_required: verificationMode !== "automatic",
      verification_mode: verificationMode,
      verification_provider: verificationProvider,
      verification_config: verificationConfig,
      max_completions_per_user: maxCompletions,
    },
  };
}

export async function GET() {
  try {
    const auth = await requireMiningAdmin();
    if (auth.response) return auth.response;

    const { data, error } = await auth.admin!
      .from("mining_missions")
      .select("id, slug, title, description, category, reward_points, enabled, approval_required, verification_mode, verification_provider, verification_config, max_completions_per_user, created_at, updated_at")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json(
      { success: true, missions: data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Mining missions GET error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load missions." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireMiningAdmin();
    if (auth.response) return auth.response;

    const body = await request.json();
    const validation = validateMission(body);

    if (validation.error) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 400 }
      );
    }

    const { data, error } = await auth.admin!
      .from("mining_missions")
      .insert(validation.values!)
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { success: false, error: "That mission slug already exists." },
          { status: 409 }
        );
      }
      throw error;
    }

    return NextResponse.json({ success: true, mission: data }, { status: 201 });
  } catch (error) {
    console.error("Mining missions POST error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to create mission." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireMiningAdmin();
    if (auth.response) return auth.response;

    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json(
        { success: false, error: "A valid mission ID is required." },
        { status: 400 }
      );
    }

    const validation = validateMission(body);
    if (validation.error) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 400 }
      );
    }

    const { data, error } = await auth.admin!
      .from("mining_missions")
      .update({ ...validation.values!, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { success: false, error: "That mission slug already exists." },
          { status: 409 }
        );
      }
      if (error.code === "PGRST116") {
        return NextResponse.json(
          { success: false, error: "Mission not found." },
          { status: 404 }
        );
      }
      throw error;
    }

    return NextResponse.json({ success: true, mission: data });
  } catch (error) {
    console.error("Mining missions PATCH error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to update mission." },
      { status: 500 }
    );
  }
}
