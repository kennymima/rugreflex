import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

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

    const questionId =
      typeof body.questionId === "string"
        ? body.questionId.trim()
        : "";

    const selectedOption = body.selectedOption;

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(questionId)) {
      return NextResponse.json(
        { success: false, error: "A valid question ID is required." },
        { status: 400 }
      );
    }

    if (
      !Number.isSafeInteger(selectedOption) ||
      selectedOption < 0
    ) {
      return NextResponse.json(
        { success: false, error: "Choose a valid answer option." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc(
      "submit_mining_daily_answer",
      {
        p_user_id: user.id,
        p_question_id: questionId,
        p_selected_option: selectedOption,
      }
    );

    if (error) {
      console.error("Mining daily answer RPC error:", error);

      const expectedErrors = [
        "Mining campaign is not active",
        "Today's question is not available yet",
        "No active question found for today",
        "Invalid answer option",
      ];

      const expectedError = expectedErrors.find((message) =>
        error.message.includes(message)
      );

      return NextResponse.json(
        {
          success: false,
          error: expectedError || "Unable to submit your answer.",
        },
        { status: expectedError ? 400 : 500 }
      );
    }

    if (data?.status === "already_answered") {
      return NextResponse.json(
        {
          success: true,
          status: "already_answered",
          message: "You have already answered today's question.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      status: data?.status,
      correct: data?.correct,
      pointsAwarded: data?.points_awarded ?? 0,
      explanation: data?.explanation ?? null,
    });
  } catch (error) {
    console.error("Mining answer API error:", error);

    return NextResponse.json(
      { success: false, error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
