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

  return { admin, userId: user.id };
}

export async function GET() {
  try {
    const auth = await requireMiningAdmin();
    if (auth.response) return auth.response;

    const { data, error } = await auth.admin!
      .from("mining_campaign_settings")
      .select("enabled, starts_at, ends_at, release_time_utc, updated_at")
      .eq("id", true)
      .single();

    if (error) throw error;

    return NextResponse.json(
      { success: true, campaign: data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Mining campaign GET error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load campaign settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireMiningAdmin();
    if (auth.response) return auth.response;

    const body = await request.json();

    if (typeof body.enabled !== "boolean") {
      return NextResponse.json(
        { success: false, error: "Campaign status must be enabled or disabled." },
        { status: 400 }
      );
    }

    const startsAt = body.startsAt === "" || body.startsAt == null
      ? null : body.startsAt;
    const endsAt = body.endsAt === "" || body.endsAt == null
      ? null : body.endsAt;
    const releaseTime = body.releaseTimeUtc;

    if (
      (startsAt !== null && (typeof startsAt !== "string" || !Number.isFinite(Date.parse(startsAt)))) ||
      (endsAt !== null && (typeof endsAt !== "string" || !Number.isFinite(Date.parse(endsAt))))
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid campaign date or time." },
        { status: 400 }
      );
    }

    if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
      return NextResponse.json(
        { success: false, error: "Campaign end must be later than its start." },
        { status: 400 }
      );
    }

    if (
      typeof releaseTime !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(releaseTime)
    ) {
      return NextResponse.json(
        { success: false, error: "Daily release time must be a valid UTC time." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.admin!
      .from("mining_campaign_settings")
      .update({
        enabled: body.enabled,
        starts_at: startsAt,
        ends_at: endsAt,
        release_time_utc: releaseTime,
        updated_by: auth.userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", true)
      .select("enabled, starts_at, ends_at, release_time_utc, updated_at")
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, campaign: data });
  } catch (error) {
    console.error("Mining campaign PATCH error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to update campaign settings." },
      { status: 500 }
    );
  }
}
