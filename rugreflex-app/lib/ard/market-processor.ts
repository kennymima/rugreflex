import { getArdDexScreenerData } from "@/lib/ard/dexscreener";
import { createAdminClient } from "@/lib/supabase/server";
import { processArdLiquidityRules } from "@/lib/ard/liquidity-rule-processor";

export async function processArdMarketJob(job: {
  asset_id: string;
  user_id: string;
}) {
  const admin = await createAdminClient();

  const { data: asset, error: assetError } = await admin
    .from("ard_assets")
    .select("id,user_id,token_mint,is_active")
    .eq("id", job.asset_id)
    .eq("user_id", job.user_id)
    .maybeSingle();

  if (assetError) {
    throw new Error("ARD_ASSET_LOOKUP_FAILED");
  }

  if (!asset || !asset.is_active) {
    return { skipped: true, reason: "ASSET_INACTIVE_OR_MISSING" };
  }

  const market = await getArdDexScreenerData(asset.token_mint);

  const observedAt = new Date().toISOString();

  const { error: snapshotError } = await admin
    .from("ard_market_snapshots")
    .insert({
      user_id: job.user_id,
      asset_id: job.asset_id,
      price_usd: market.priceUsd,
      liquidity_usd: market.liquidityUsd,
      volume_24h_usd: market.volume24hUsd,
      data_source: "dexscreener",
      observed_at: observedAt,
      is_stale: false,
      metadata: {
        liquidity_scope: "largest_solana_pair_only",
        pair_address: market.pairAddress,
        pair_url: market.pairUrl,
        dex: market.dex,
        pair_count: market.pairCount,
        fdv_usd: market.fdv,
        market_cap_usd: market.marketCap,
      },
    });

  if (snapshotError) {
    throw new Error("ARD_MARKET_SNAPSHOT_SAVE_FAILED");
  }

  const ruleResults = await processArdLiquidityRules(
    job.asset_id,
    job.user_id,
    market.liquidityUsd,
    observedAt,
  );

  return {
    skipped: false,
    assetId: job.asset_id,
    priceUsd: market.priceUsd,
    largestPairLiquidityUsd: market.liquidityUsd,
    volume24hUsd: market.volume24hUsd,
    pairCount: market.pairCount,
    liquidityRules: ruleResults,
  };
}
