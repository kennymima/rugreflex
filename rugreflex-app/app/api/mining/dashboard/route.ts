import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const admin = await createAdminClient();

    const { data: campaign, error: campaignError } = await admin
      .from("mining_campaign_settings")
      .select("enabled, starts_at, ends_at, release_time_utc")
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

    // Enabled missions remain publicly visible, even while the campaign is off.
    const { data: missions, error: missionsError } = await admin
      .from("mining_missions")
      .select(
        "id, slug, title, description, category, reward_points, approval_required, max_completions_per_user"
      )
      .eq("enabled", true)
      .order("created_at", { ascending: true });

    if (missionsError) throw missionsError;

    let pointsBalance = 0;
    let submissions: { mission_id: string; status: string }[] = [];

    // Personal account information is only retrieved for signed-in users.
    if (user) {
      const [
        { data: ledger, error: ledgerError },
        { data: userSubmissions, error: submissionsError },
      ] = await Promise.all([
        admin
          .from("mining_points_ledger")
          .select("points_awarded")
          .eq("user_id", user.id),
        admin
          .from("mining_submissions")
          .select("mission_id, status")
          .eq("user_id", user.id),
      ]);

      if (ledgerError || submissionsError) {
        throw new Error("Unable to retrieve Mining account data.");
      }

      pointsBalance = (ledger ?? []).reduce(
        (total, entry) => total + entry.points_awarded,
        0
      );

      submissions = userSubmissions ?? [];
    }

    const missionList = (missions ?? []).map((mission) => {
      const userSubmissions = submissions.filter(
        (submission) => submission.mission_id === mission.id
      );

      return {
        ...mission,
        completedCount: userSubmissions.filter(
          (submission) => submission.status === "approved"
        ).length,
        pendingCount: userSubmissions.filter(
          (submission) => submission.status === "pending"
        ).length,
      };
    });

    let dailyQuestion = null;

    // Daily quiz is available only during an active campaign.
    if (active && user) {
      const today = now.toISOString().slice(0, 10);
      const currentTime = now.toISOString().slice(11, 19);

      if (currentTime >= campaign.release_time_utc) {
        const { data: question, error: questionError } = await admin
          .from("mining_daily_questions")
          .select("id, question, options, publish_on, reward_points")
          .eq("publish_on", today)
          .eq("status", "scheduled")
          .maybeSingle();

        if (questionError) throw questionError;

        if (question) {
          const { data: answer, error: answerError } = await admin
            .from("mining_daily_answers")
            .select("id, points_awarded")
            .eq("question_id", question.id)
            .eq("user_id", user.id)
            .maybeSingle();

          if (answerError) throw answerError;

          dailyQuestion = {
            id: question.id,
            question: question.question,
            options: question.options,
            publishOn: question.publish_on,
            rewardPoints: question.reward_points,
            answered: Boolean(answer),
            pointsAwarded: answer?.points_awarded ?? 0,
          };
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        authenticated: Boolean(user),
        active,
        pointsBalance,
        missions: missionList,
        dailyQuestion,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Mining dashboard error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to load Mining dashboard." },
      { status: 500 }
    );
  }
}
