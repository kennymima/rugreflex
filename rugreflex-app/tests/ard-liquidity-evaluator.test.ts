import { describe, expect, it } from "vitest";
import { evaluateArdLiquidityRule } from "@/lib/ard/liquidity-evaluator";

const rule = {
  id: "rule-1",
  operator: "lte" as const,
  threshold_value: -30,
  baseline_liquidity_usd: 10000,
};

describe("evaluateArdLiquidityRule", () => {
  it("detects a liquidity drop beyond the threshold", () => {
    const result = evaluateArdLiquidityRule(rule, 6000);
    expect(result.changePercent).toBe(-40);
    expect(result.triggered).toBe(true);
  });

  it("does not trigger when the drop is below the threshold", () => {
    const result = evaluateArdLiquidityRule(rule, 8000);
    expect(result.changePercent).toBe(-20);
    expect(result.triggered).toBe(false);
  });

  it("triggers at an inclusive threshold", () => {
    const result = evaluateArdLiquidityRule(rule, 7000);
    expect(result.triggered).toBe(true);
  });

  it("rejects an invalid baseline", () => {
    expect(() =>
      evaluateArdLiquidityRule(
        { ...rule, baseline_liquidity_usd: 0 },
        5000,
      ),
    ).toThrow("ARD_LIQUIDITY_EVALUATION_INPUT_INVALID");
  });

  it("supports liquidity increases", () => {
    const result = evaluateArdLiquidityRule(
      { ...rule, operator: "gte", threshold_value: 25 },
      13000,
    );
    expect(result.changePercent).toBe(30);
    expect(result.triggered).toBe(true);
  });
});
