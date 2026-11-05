import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const admin = await createAdminClient();

    const { data: { user } } = await supabase.auth.getUser();

    const { data: campaign, error: campaignError } = await admin
      .from("mining_campaign_settings")
      .select("enabled, starts_at, ends_at")
      .eq("id", true)
      .maybeSingle();

    if (campaignError) throw campaignError;

    const now = Date.now();
    const campaignActive =
      !!campaign?.enabled &&
      (!campaign.starts_at || now >= new Date(campaign.starts_at).getTime()) &&
      (!campaign.ends_at || now < new Date(campaign.ends_at).getTime());

    if (!campaignActive) {
      return NextResponse.json({ success: true, challenges: [] });
    }

    const { data: challenges, error } = await admin
      .from("mining_creator_challenges")
      .select(`
        id,
        title,
        description,
        content_requirements,
        reward_points,
        platforms,
        max_submissions_per_user,
        starts_at,
        ends_at
      `)
      .eq("status", "published")
      .eq("enabled", true)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const available = (challenges || []).filter((challenge) =>
      (!challenge.starts_at || now >= new Date(challenge.starts_at).getTime()) &&
      (!challenge.ends_at || now < new Date(challenge.ends_at).getTime())
    );

    let submissions: Array<{
      id: string;
      challenge_id: string;
      status: "pending" | "approved" | "rejected";
      review_reason: string | null;
      content_url: string;
    }> = [];

    if (user && available.length > 0) {
      const { data, error: submissionError } = await admin
        .from("mining_creator_submissions")
        .select("id, challenge_id, status, review_reason, content_url")
        .eq("user_id", user.id)
        .in("challenge_id", available.map((item) => item.id))
        .order("submitted_at", { ascending: false });

      if (submissionError) throw submissionError;
      submissions = data || [];
    }

    return NextResponse.json({
      success: true,
      challenges: available.map((challenge) => ({
        ...challenge,
        my_submissions: submissions.filter(
          (submission) => submission.challenge_id === challenge.id
        ),
      })),
    });
  } catch (error) {
    console.error("Creator challenges GET error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load creator challenges." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Please sign in before submitting a video." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const challengeId = String(body.challengeId || "");
    const platform = String(body.platform || "").trim().toLowerCase();
    const contentUrl = String(body.contentUrl || "").trim();
    const title = String(body.title || "").trim();
    const notes = String(body.notes || "").trim();

    if (!challengeId || !platform || !contentUrl) {
      return NextResponse.json(
        { success: false, error: "Challenge, platform and video URL are required." },
        { status: 400 }
      );
    }

    if (contentUrl.length > 2048 || title.length > 200 || notes.length > 2000) {
      return NextResponse.json(
        { success: false, error: "One or more fields exceed the allowed length." },
        { status: 400 }
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(contentUrl);
    } catch {
      return NextResponse.json(
        { success: false, error: "Enter a valid video URL." },
        { status: 400 }
      );
    }

    if (parsedUrl.protocol !== "https:") {
      return NextResponse.json(
        { success: false, error: "Video links must use HTTPS." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc(
      "submit_mining_creator_submission",
      {
        p_challenge_id: challengeId,
        p_platform: platform,
        p_content_url: contentUrl,
        p_content_title: title || null,
        p_notes: notes || null,
      }
    );

    if (error) {
      console.error("Creator submission RPC error:", error);
      return NextResponse.json(
        { success: false, error: error.message || "Video submission failed." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      submission: data,
    });
  } catch (error) {
    console.error("Creator challenges POST error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to submit your video." },
      { status: 500 }
    );
  }
}
