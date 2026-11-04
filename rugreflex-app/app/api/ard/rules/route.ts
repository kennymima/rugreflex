import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const OPERATORS = ["lt", "lte", "gt", "gte"] as const;

function fail(message: string, status = 500) {
  return NextResponse.json(
    { success: false, error: message },
    { status },
  );
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return fail("Authentication required", 401);
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return fail("A valid JSON request body is required", 400);
    }

    if (!body || typeof body !== "object") {
      return fail("A valid rule request is required", 400);
    }

    const input = body as Record<string, unknown>;
    const assetId = input.asset_id;
    const ruleName = input.rule_name;
    const operator = input.operator;
    const threshold = input.threshold_value;
    const evaluationWindow = input.evaluation_window_seconds ?? 300;
    const cooldown = input.cooldown_seconds ?? 300;
    const triggerOnce = input.trigger_once ?? true;

    if (
      typeof assetId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assetId)
    ) {
      return fail("A valid asset ID is required", 400);
    }

    if (
      typeof ruleName !== "string" ||
      !ruleName.trim() ||
      ruleName.trim().length > 100
    ) {
      return fail("Rule name must contain 1–100 characters", 400);
    }

    if (
      typeof operator !== "string" ||
      !OPERATORS.includes(operator as (typeof OPERATORS)[number])
    ) {
      return fail("A valid rule operator is required", 400);
    }

    if (
      typeof threshold !== "number" ||
      !Number.isFinite(threshold) ||
      threshold < -100 ||
      threshold > 100
    ) {
      return fail("Threshold must be a percentage between -100 and 100", 400);
    }

    if (
      typeof evaluationWindow !== "number" ||
      !Number.isInteger(evaluationWindow) ||
      evaluationWindow < 10 ||
      evaluationWindow > 604800
    ) {
      return fail("Evaluation window must be between 10 and 604800 seconds", 400);
    }

    if (
      typeof cooldown !== "number" ||
      !Number.isInteger(cooldown) ||
      cooldown < 0 ||
      cooldown > 2592000
    ) {
      return fail("Cooldown must be between 0 and 2592000 seconds", 400);
    }

    if (typeof triggerOnce !== "boolean") {
      return fail("trigger_once must be a boolean", 400);
    }

    const admin = await createAdminClient();

    const { data: asset, error: assetError } = await admin
      .from("ard_assets")
      .select("id,is_active")
      .eq("id", assetId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (assetError) {
      return fail("Unable to verify the asset");
    }

    if (!asset) {
      return fail("Asset not found", 404);
    }

    if (!asset.is_active) {
      return fail("This asset is inactive", 409);
    }

    const { data: snapshot, error: snapshotError } = await admin
      .from("ard_market_snapshots")
      .select("liquidity_usd,observed_at,is_stale")
      .eq("asset_id", assetId)
      .eq("user_id", user.id)
      .eq("is_stale", false)
      .not("liquidity_usd", "is", null)
      .order("observed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (snapshotError) {
      return fail("Unable to retrieve the market baseline");
    }

    if (!snapshot || Number(snapshot.liquidity_usd) <= 0) {
      return fail(
        "A valid market liquidity snapshot is required before creating this rule",
        409,
      );
    }

    const { data: rule, error: insertError } = await admin
      .from("ard_protection_rules")
      .insert({
        user_id: user.id,
        asset_id: assetId,
        rule_name: ruleName.trim(),
        trigger_metric: "liquidity_change_percent",
        operator,
        threshold_value: threshold,
        baseline_liquidity_usd: snapshot.liquidity_usd,
        baseline_captured_at: snapshot.observed_at,
        baseline_data_source: "ard_market_snapshots",
        evaluation_window_seconds: evaluationWindow,
        action_mode: "alert",
        trigger_once: triggerOnce,
        cooldown_seconds: cooldown,
        is_enabled: true,
      })
      .select("*")
      .single();

    if (insertError || !rule) {
      return fail("Unable to create the protection rule");
    }

    return NextResponse.json({
      success: true,
      rule,
      baseline: {
        liquidityUsd: Number(snapshot.liquidity_usd),
        observedAt: snapshot.observed_at,
        source: "ard_market_snapshots",
      },
    }, { status: 201 });
  } catch {
    return fail("ARD protection rule creation failed unexpectedly");
  }
}
