import { NextResponse } from "next/server";
import {
  createClient,
  createAdminClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Authenticate the user through their existing session.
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

    const admin = await createAdminClient();

    // Read campaign configuration.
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
      (!campaign.starts_at ||
        now >= new Date(campaign.starts_at)) &&
      (!campaign.ends_at ||
        now < new Date(campaign.ends_at))
    );

    if (!active) {
      return NextResponse.json(
        {
          success: true,
          active: false,
          pointsBalance: 0,
          missions: [],
          dailyQuestion: null,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // Use UTC for daily question scheduling.
    const today = now.toISOString().slice(0, 10);
    const currentTime = now.toISOString().slice(11, 19);

    // Retrieve only this authenticated user's records.
    const [
      { data: ledger, error: ledgerError },
      { data: missions, error: missionsError },
      { data: submissions, error: submissionsError },
    ] = await Promise.all([
      admin
        .from("mining_points_ledger")
        .select("points_awarded")
        .eq("user_id", user.id),

      admin
        .from("mining_missions")
        .select(
          "id, slug, title, description, category, reward_points, approval_required, max_completions_per_user"
        )
        .eq("enabled", true)
        .order("created_at", { ascending: true }),

      admin
        .from("mining_submissions")
        .select("mission_id, status")
        .eq("user_id", user.id),
    ]);

    if (ledgerError || missionsError || submissionsError) {
      throw new Error("Unable to retrieve Mining dashboard data.");
    }

    const pointsBalance = (ledger ?? []).reduce(
      (total, entry) => total + entry.points_awarded,
      0
    );

    const missionList = (missions ?? []).map((mission) => {
      const userSubmissions = (submissions ?? []).filter(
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

    // Release today's question only after its configured UTC time.
    let dailyQuestion = null;

    if (currentTime >= campaign.release_time_utc) {
      const { data: question, error: questionError } = await admin
        .from("mining_daily_questions")
        .select("id, question, options, publish_on, reward_points")
        .eq("publish_on", today)
        .eq("status", "scheduled")
        .maybeSingle();

      if (questionError) {
        throw new Error("Unable to retrieve today's question.");
      }

      if (question) {
        const { data: answer, error: answerError } = await admin
          .from("mining_daily_answers")
          .select("id, points_awarded")
          .eq("question_id", question.id)
          .eq("user_id", user.id)
          .maybeSingle();

        if (answerError) {
          throw new Error("Unable to retrieve answer status.");
        }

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

    return NextResponse.json(
      {
        success: true,
        active: true,
        pointsBalance,
        missions: missionList,
        dailyQuestion,
      },
      {
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    console.error("Mining dashboard error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to load Mining dashboard.",
      },
      { status: 500 }
    );
  }
}
