import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({
        success: true,
        authenticated: false,
        active: false,
        canClaim: false,
        streakCount: 0,
        nextClaimAt: null,
        lastClaimAt: null,
      });
    }

    const admin = await createAdminClient();

    const { data: campaign, error: campaignError } = await admin
      .from("mining_campaign_settings")
      .select("enabled, starts_at, ends_at")
      .eq("id", true)
      .maybeSingle();

    if (campaignError || !campaign) {
      return NextResponse.json(
        { success: false, error: "Mining configuration unavailable." },
        { status: 503 }
      );
    }

    const now = new Date();

    const active = Boolean(
      campaign.enabled &&
      (!campaign.starts_at || now >= new Date(campaign.starts_at)) &&
      (!campaign.ends_at || now < new Date(campaign.ends_at))
    );

    const { data: latestClaim, error: claimError } = await admin
      .from("mining_daily_login_claims")
      .select("claimed_at, streak_count, base_points, bonus_points, total_points")
      .eq("user_id", user.id)
      .order("claimed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (claimError) throw claimError;

    const lastClaimAt = latestClaim?.claimed_at ?? null;
    const nextClaimAt = lastClaimAt
      ? new Date(
          new Date(lastClaimAt).getTime() + 24 * 60 * 60 * 1000
        ).toISOString()
      : null;

    const canClaim = Boolean(
      active && (!nextClaimAt || now >= new Date(nextClaimAt))
    );

    return NextResponse.json(
      {
        success: true,
        authenticated: true,
        active,
        canClaim,
        streakCount: latestClaim?.streak_count ?? 0,
        lastClaimAt,
        nextClaimAt,
        lastReward: latestClaim
          ? {
              basePoints: latestClaim.base_points,
              bonusPoints: latestClaim.bonus_points,
              totalPoints: latestClaim.total_points,
            }
          : null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Daily Login status error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to load Daily Login status." },
      { status: 500 }
    );
  }
}
