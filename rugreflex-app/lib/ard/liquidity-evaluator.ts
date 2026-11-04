export type ArdLiquidityRule = {
  id: string;
  operator: "lt" | "lte" | "gt" | "gte";
  threshold_value: number;
  baseline_liquidity_usd: number;
};

export type ArdLiquidityEvaluation = {
  ruleId: string;
  baselineLiquidityUsd: number;
  currentLiquidityUsd: number;
  changePercent: number;
  thresholdPercent: number;
  triggered: boolean;
};

export function evaluateArdLiquidityRule(
  rule: ArdLiquidityRule,
  currentLiquidityUsd: number,
): ArdLiquidityEvaluation {
  const baseline = Number(rule.baseline_liquidity_usd);
  const current = Number(currentLiquidityUsd);
  const threshold = Number(rule.threshold_value);

  if (
    !Number.isFinite(baseline) ||
    baseline <= 0 ||
    !Number.isFinite(current) ||
    current < 0 ||
    !Number.isFinite(threshold)
  ) {
    throw new Error("ARD_LIQUIDITY_EVALUATION_INPUT_INVALID");
  }

  const changePercent = ((current - baseline) / baseline) * 100;

  let triggered = false;

  switch (rule.operator) {
    case "lt":
      triggered = changePercent < threshold;
      break;
    case "lte":
      triggered = changePercent <= threshold;
      break;
    case "gt":
      triggered = changePercent > threshold;
      break;
    case "gte":
      triggered = changePercent >= threshold;
      break;
    default:
      throw new Error("ARD_LIQUIDITY_OPERATOR_INVALID");
  }

  return {
    ruleId: rule.id,
    baselineLiquidityUsd: baseline,
    currentLiquidityUsd: current,
    changePercent,
    thresholdPercent: threshold,
    triggered,
  };
}
