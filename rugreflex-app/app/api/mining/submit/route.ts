import { NextResponse } from "next/server";
import {
  createClient,
  createAdminClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const allowedPlatforms = [
  "x",
  "twitter",
  "telegram",
  "discord",
  "reddit",
  "youtube",
  "tiktok",
  "instagram",
  "other",
];

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const missionId =
      typeof body.missionId === "string"
        ? body.missionId.trim()
        : "";

    const completionKey =
      typeof body.completionKey === "string"
        ? body.completionKey.trim()
        : "";

    const evidenceUrl =
      typeof body.evidenceUrl === "string"
        ? body.evidenceUrl.trim()
        : "";

    const platform =
      typeof body.platform === "string"
        ? body.platform.trim().toLowerCase()
        : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : "";

    if (!missionId || !completionKey || !evidenceUrl || !platform) {
      return NextResponse.json(
        {
          success: false,
          error: "Mission, completion key, evidence URL and platform are required.",
        },
        { status: 400 }
      );
    }

    if (completionKey.length > 150) {
      return NextResponse.json(
        { success: false, error: "Invalid completion key." },
        { status: 400 }
      );
    }

    if (!allowedPlatforms.includes(platform)) {
      return NextResponse.json(
        { success: false, error: "Unsupported platform." },
        { status: 400 }
      );
    }

    if (description.length > 1000) {
      return NextResponse.json(
        { success: false, error: "Description is too long." },
        { status: 400 }
      );
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(evidenceUrl);
    } catch {
      return NextResponse.json(
        { success: false, error: "Enter a valid public evidence URL." },
        { status: 400 }
      );
    }

    if (
      parsedUrl.protocol !== "https:" &&
      parsedUrl.protocol !== "http:"
    ) {
      return NextResponse.json(
        { success: false, error: "Evidence URL must use HTTP or HTTPS." },
        { status: 400 }
      );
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

    if (!active) {
      return NextResponse.json(
        { success: false, error: "REFLEX Mining is not currently active." },
        { status: 403 }
      );
    }

    const { data: mission, error: missionError } = await admin
      .from("mining_missions")
      .select("id, reward_points, max_completions_per_user, approval_required")
      .eq("id", missionId)
      .eq("enabled", true)
      .maybeSingle();

    if (missionError) {
      throw new Error("Unable to retrieve mission.");
    }

    if (!mission) {
      return NextResponse.json(
        { success: false, error: "Mission not found or unavailable." },
        { status: 404 }
      );
    }

    const { data: existing, error: existingError } = await admin
      .from("mining_submissions")
      .select("id, status")
      .eq("user_id", user.id)
      .eq("mission_id", mission.id);

    if (existingError) {
      throw new Error("Unable to check previous submissions.");
    }

    const submissions = existing ?? [];

    if (
      submissions.some(
        (submission) => submission.status === "pending"
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "You already have a submission awaiting review for this mission.",
        },
        { status: 409 }
      );
    }

    if (
      submissions.filter(
        (submission) => submission.status === "approved"
      ).length >= mission.max_completions_per_user
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "You have reached the completion limit for this mission.",
        },
        { status: 409 }
      );
    }

    const { data: submission, error: insertError } = await admin
      .from("mining_submissions")
      .insert({
        user_id: user.id,
        mission_id: mission.id,
        completion_key: completionKey,
        evidence_url: parsedUrl.toString(),
        platform,
        description: description || null,
        status: "pending",
      })
      .select("id, status, submitted_at")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json(
          {
            success: false,
            error: "This completion has already been submitted.",
          },
          { status: 409 }
        );
      }

      throw new Error(insertError.message);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Mission submitted successfully for review.",
        submission,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Mining submission error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to submit mission. Please try again.",
      },
      { status: 500 }
    );
  }
}
