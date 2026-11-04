import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STATUSES = ["draft", "scheduled", "archived"];

async function requireMiningAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      response: NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 }
      ),
    };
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
    return {
      response: NextResponse.json(
        { success: false, error: "Administrator access required." },
        { status: 403 }
      ),
    };
  }

  return { admin, userId: user.id };
}

function validateQuestion(body: any) {
  const question =
    typeof body.question === "string" ? body.question.trim() : "";

  const explanation =
    typeof body.explanation === "string" ? body.explanation.trim() : "";

  const publishOn =
    typeof body.publishOn === "string" ? body.publishOn : "";

  const options = body.options;
  const correctOption = body.correctOption;
  const rewardPoints = body.rewardPoints;
  const status = body.status ?? "draft";

  if (!question || question.length > 1000) {
    return { error: "Question is required and must not exceed 1000 characters." };
  }

  const parsedDate = new Date(`${publishOn}T00:00:00.000Z`);

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(publishOn) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== publishOn
  ) {
    return { error: "A valid publication date in YYYY-MM-DD format is required." };
  }

  if (
    !Array.isArray(options) ||
    options.length < 2 ||
    options.length > 6 ||
    options.some(
      (option) =>
        typeof option !== "string" ||
        !option.trim() ||
        option.trim().length > 250
    )
  ) {
    return { error: "Provide between 2 and 6 valid answer options." };
  }

  if (
    !Number.isSafeInteger(correctOption) ||
    correctOption < 0 ||
    correctOption >= options.length
  ) {
    return { error: "Select a valid correct answer option." };
  }

  if (!Number.isSafeInteger(rewardPoints) || rewardPoints < 1) {
    return { error: "Reward points must be a whole number of 1 or more." };
  }

  if (explanation.length > 2000) {
    return { error: "Explanation must not exceed 2000 characters." };
  }

  if (!STATUSES.includes(status)) {
    return { error: "Invalid question status." };
  }

  return {
    values: {
      publish_on: publishOn,
      question,
      options: options.map((option: string) => option.trim()),
      correct_option: correctOption,
      explanation,
      reward_points: rewardPoints,
      status,
    },
  };
}

export async function GET() {
  try {
    const auth = await requireMiningAdmin();
    if (auth.response) return auth.response;

    const { data, error } = await auth.admin!
      .from("mining_daily_questions")
      .select(
        "id, publish_on, question, options, correct_option, explanation, reward_points, status, created_at, updated_at"
      )
      .order("publish_on", { ascending: true });

    if (error) throw error;

    return NextResponse.json(
      { success: true, questions: data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Mining questions GET error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load questions." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireMiningAdmin();
    if (auth.response) return auth.response;

    const body = await request.json();

    // Bulk question upload
    if (Array.isArray(body.questions)) {
      if (body.questions.length < 1 || body.questions.length > 100) {
        return NextResponse.json(
          { success: false, error: "Bulk upload must contain 1 to 100 questions." },
          { status: 400 }
        );
      }

      const prepared = [];
      const dates = new Set<string>();

      for (let i = 0; i < body.questions.length; i++) {
        const validation = validateQuestion(body.questions[i]);

        if (validation.error) {
          return NextResponse.json(
            {
              success: false,
              error: `Question ${i + 1}: ${validation.error}`,
            },
            { status: 400 }
          );
        }

        const publishOn = validation.values!.publish_on;

        if (dates.has(publishOn)) {
          return NextResponse.json(
            {
              success: false,
              error: `Duplicate publication date in upload: ${publishOn}`,
            },
            { status: 400 }
          );
        }

        dates.add(publishOn);

        prepared.push({
          ...validation.values!,
          created_by: auth.userId,
        });
      }

      const { data, error } = await auth.admin!
        .from("mining_daily_questions")
        .insert(prepared)
        .select("id, publish_on, question, reward_points, status");

      if (error) {
        if (error.code === "23505") {
          return NextResponse.json(
            {
              success: false,
              error: "One or more publication dates already have a question.",
            },
            { status: 409 }
          );
        }
        throw error;
      }

      return NextResponse.json(
        { success: true, count: data?.length ?? 0, questions: data },
        { status: 201 }
      );
    }

    // Single question creation
    const validation = validateQuestion(body);

    if (validation.error) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 400 }
      );
    }

    const { data, error } = await auth.admin!
      .from("mining_daily_questions")
      .insert({
        ...validation.values!,
        created_by: auth.userId,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { success: false, error: "A question already exists for that date." },
          { status: 409 }
        );
      }
      throw error;
    }

    return NextResponse.json(
      { success: true, question: data },
      { status: 201 }
    );
  } catch (error) {
    console.error("Mining questions POST error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to save questions." },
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

    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { success: false, error: "A valid question ID is required." },
        { status: 400 }
      );
    }

    const validation = validateQuestion(body);

    if (validation.error) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 400 }
      );
    }

    const { data, error } = await auth.admin!
      .from("mining_daily_questions")
      .update({
        ...validation.values!,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { success: false, error: "A question already exists for that date." },
          { status: 409 }
        );
      }

      if (error.code === "PGRST116") {
        return NextResponse.json(
          { success: false, error: "Question not found." },
          { status: 404 }
        );
      }

      throw error;
    }

    return NextResponse.json({ success: true, question: data });
  } catch (error) {
    console.error("Mining questions PATCH error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to update question." },
      { status: 500 }
    );
  }
}
