import { createAdminClient } from "@/lib/supabase/server";
import { evaluateArdLiquidityRule } from "@/lib/ard/liquidity-evaluator";

type Rule = {
  id: string;
  user_id: string;
  asset_id: string;
  rule_name: string;
  operator: "lt" | "lte" | "gt" | "gte";
  threshold_value: number;
  baseline_liquidity_usd: number;
  trigger_once: boolean;
  cooldown_seconds: number;
  last_triggered_at: string | null;
};

export async function processArdLiquidityRules(
  assetId: string,
  userId: string,
  currentLiquidityUsd: number,
  observedAt: string,
) {
  const admin = await createAdminClient();

  const { data: rules, error } = await admin
    .from("ard_protection_rules")
    .select(
      "id,user_id,asset_id,rule_name,operator,threshold_value,baseline_liquidity_usd,trigger_once,cooldown_seconds,last_triggered_at",
    )
    .eq("asset_id", assetId)
    .eq("user_id", userId)
    .eq("trigger_metric", "liquidity_change_percent")
    .eq("action_mode", "alert")
    .eq("is_enabled", true);

  if (error) {
    throw new Error("ARD_LIQUIDITY_RULE_LOOKUP_FAILED");
  }

  const results = {
    evaluated: 0,
    triggered: 0,
    cooldownSkipped: 0,
  };

  for (const rule of (rules ?? []) as Rule[]) {
    results.evaluated++;

    const evaluation = evaluateArdLiquidityRule(
      rule,
      currentLiquidityUsd,
    );

    if (!evaluation.triggered) continue;

    const now = Date.now();
    if (rule.last_triggered_at) {
      const lastTriggered = Date.parse(rule.last_triggered_at);
      const cooldownMs = rule.cooldown_seconds * 1000;

      if (
        Number.isFinite(lastTriggered) &&
        now - lastTriggered < cooldownMs
      ) {
        results.cooldownSkipped++;
        continue;
      }
    }

    const severity =
      evaluation.changePercent <= -80
        ? "critical"
        : evaluation.changePercent <= -50
          ? "high"
          : evaluation.changePercent <= -30
            ? "suspicious"
            : "normal";

    const change = evaluation.changePercent.toFixed(2);
    const title = `Liquidity protection triggered: ${rule.rule_name}`;
    const summary =
      `Liquidity changed by ${change}% from the rule baseline. ` +
      `Current liquidity: $${currentLiquidityUsd.toFixed(2)}.`;

    const { data: event, error: eventError } = await admin
      .from("ard_threat_events")
      .insert({
        user_id: userId,
        asset_id: assetId,
        threat_type: "liquidity_drop",
        severity,
        title,
        summary,
        evidence: {
          rule_id: rule.id,
          rule_name: rule.rule_name,
          baseline_liquidity_usd: evaluation.baselineLiquidityUsd,
          current_liquidity_usd: evaluation.currentLiquidityUsd,
          change_percent: evaluation.changePercent,
          threshold_percent: evaluation.thresholdPercent,
          operator: rule.operator,
          liquidity_scope: "largest_solana_pair_only",
        },
        observed_data_at: observedAt,
        data_sources: ["dexscreener"],
      })
      .select("id")
      .single();

    if (eventError || !event) {
      throw new Error("ARD_LIQUIDITY_THREAT_EVENT_SAVE_FAILED");
    }

    const { error: notificationError } = await admin
      .from("ard_notifications")
      .insert({
        user_id: userId,
        threat_event_id: event.id,
        rule_id: rule.id,
        notification_type: "liquidity_protection",
        title,
        body: summary,
        payload: {
          asset_id: assetId,
          rule_id: rule.id,
          threat_event_id: event.id,
          change_percent: evaluation.changePercent,
          severity,
        },
        delivery_status: "queued",
      });

    if (notificationError) {
      throw new Error("ARD_LIQUIDITY_NOTIFICATION_SAVE_FAILED");
    }

    const { error: updateError } = await admin
      .from("ard_protection_rules")
      .update({
        last_triggered_at: new Date().toISOString(),
        ...(rule.trigger_once ? { is_enabled: false } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", rule.id)
      .eq("user_id", userId)
      .eq("is_enabled", true);

    if (updateError) {
      throw new Error("ARD_LIQUIDITY_RULE_UPDATE_FAILED");
    }

    results.triggered++;
  }

  return results;
}
