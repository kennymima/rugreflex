import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

const ALLOWED_PLATFORMS = [
  "youtube",
  "tiktok",
  "facebook",
  "instagram",
  "x",
  "other",
];

async function requireMiningAdmin() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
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
    return {
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { admin, userId: user.id };
}

function validateChallenge(body: any) {
  const title = String(body.title ?? "").trim();
  const slug = String(body.slug ?? "").trim().toLowerCase();
  const description = String(body.description ?? "").trim();
  const contentRequirements = String(body.contentRequirements ?? "").trim();
  const rewardPoints = Number(body.rewardPoints);
  const maxSubmissionsPerUser = Number(body.maxSubmissionsPerUser ?? 1);
  const status = body.status ?? "draft";
  const enabled = body.enabled ?? true;

  if (title.length < 3 || title.length > 150) {
    return { error: "Title must be between 3 and 150 characters." };
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { error: "Slug must contain lowercase letters, numbers and hyphens." };
  }

  if (description.length < 10 || description.length > 5000) {
    return { error: "Description must be between 10 and 5000 characters." };
  }

  if (contentRequirements.length > 5000) {
    return { error: "Content requirements cannot exceed 5000 characters." };
  }

  if (!Number.isSafeInteger(rewardPoints) || rewardPoints < 1) {
    return { error: "Reward points must be a positive whole number." };
  }

  if (
    !Number.isSafeInteger(maxSubmissionsPerUser) ||
    maxSubmissionsPerUser < 1 ||
    maxSubmissionsPerUser > 100
  ) {
    return { error: "Maximum submissions must be between 1 and 100." };
  }

  if (!["draft", "published", "archived"].includes(status)) {
    return { error: "Invalid challenge status." };
  }

  if (typeof enabled !== "boolean") {
    return { error: "Enabled must be true or false." };
  }

  if (!Array.isArray(body.platforms) || body.platforms.length === 0) {
    return { error: "Select at least one platform." };
  }

  const platforms = [...new Set(body.platforms.map((p: unknown) =>
    String(p).toLowerCase()
  ))];

  if (platforms.some((p: unknown) => !ALLOWED_PLATFORMS.includes(String(p)))) {
    return { error: "One or more platforms are not supported." };
  }

  const parseDate = (value: unknown) => {
    if (value === null || value === undefined || value === "") return null;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return undefined;
    return date.toISOString();
  };

  const startsAt = parseDate(body.startsAt);
  const endsAt = parseDate(body.endsAt);

  if (startsAt === undefined || endsAt === undefined) {
    return { error: "Invalid challenge start or end date." };
  }

  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    return { error: "End date must be later than start date." };
  }

  return {
    data: {
      title,
      slug,
      description,
      content_requirements: contentRequirements || "",
      reward_points: rewardPoints,
      max_submissions_per_user: maxSubmissionsPerUser,
      platforms,
      status,
      enabled,
      starts_at: startsAt,
      ends_at: endsAt,
    },
  };
}

export async function GET() {
  const auth = await requireMiningAdmin();
  if ("response" in auth) return auth.response;

  const { data, error } = await auth.admin
    .from("mining_creator_challenges")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ challenges: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireMiningAdmin();
  if ("response" in auth) return auth.response;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const validated = validateChallenge(body);
  if ("error" in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const { data, error } = await auth.admin
    .from("mining_creator_challenges")
    .insert({
      ...validated.data,
      created_by: auth.userId,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: error.code === "23505" ? "That challenge slug already exists." : error.message },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }

  return NextResponse.json({ challenge: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireMiningAdmin();
  if ("response" in auth) return auth.response;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const id = String(body.id ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "A valid challenge ID is required." }, { status: 400 });
  }

  const validated = validateChallenge(body);
  if ("error" in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const { data, error } = await auth.admin
    .from("mining_creator_challenges")
    .update({
      ...validated.data,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: error.code === "23505" ? "That challenge slug already exists." : error.message },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }

  if (!data) {
    return NextResponse.json({ error: "Challenge not found." }, { status: 404 });
  }

  return NextResponse.json({ challenge: data });
}
