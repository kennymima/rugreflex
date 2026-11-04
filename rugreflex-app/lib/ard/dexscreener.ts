export type ArdDexMarket = {
  priceUsd: number;
  liquidityUsd: number;
  volume24hUsd: number | null;
  pairAddress: string;
  pairUrl: string;
  dex: string;
  pairCount: number;
  fdv: number | null;
  marketCap: number | null;
};

export async function getArdDexScreenerData(
  mint: string,
): Promise<ArdDexMarket> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(
      `https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(mint)}`,
      {
        cache: "no-store",
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      throw new Error("ARD_MARKET_PROVIDER_FAILED");
    }

    const data: unknown = await response.json();

    if (
      !data ||
      typeof data !== "object" ||
      !("pairs" in data)
    ) {
      throw new Error("ARD_MARKET_RESPONSE_INVALID");
    }

    const rawPairs = data.pairs;

    if (rawPairs !== null && !Array.isArray(rawPairs)) {
      throw new Error("ARD_MARKET_RESPONSE_INVALID");
    }

    const pairs = (Array.isArray(rawPairs) ? rawPairs : [])
      .filter(
        (pair): pair is Record<string, unknown> =>
          !!pair &&
          typeof pair === "object" &&
          pair.chainId === "solana",
      )
      .sort((a, b) => {
        const aLiquidity =
          Number((a.liquidity as Record<string, unknown> | undefined)?.usd);
        const bLiquidity =
          Number((b.liquidity as Record<string, unknown> | undefined)?.usd);

        return (
          (Number.isFinite(bLiquidity) ? bLiquidity : 0) -
          (Number.isFinite(aLiquidity) ? aLiquidity : 0)
        );
      });

    const pair = pairs[0];

    if (!pair) {
      throw new Error("ARD_MARKET_DATA_UNAVAILABLE");
    }

    const priceUsd = Number(pair.priceUsd);
    const liquidityUsd = Number(
      (pair.liquidity as Record<string, unknown> | undefined)?.usd,
    );
    const volumeRaw = (
      pair.volume as Record<string, unknown> | undefined
    )?.h24;
    const volume24hUsd =
      volumeRaw == null ? null : Number(volumeRaw);

    if (
      !Number.isFinite(priceUsd) ||
      priceUsd <= 0 ||
      !Number.isFinite(liquidityUsd) ||
      liquidityUsd < 0 ||
      (volume24hUsd !== null &&
        (!Number.isFinite(volume24hUsd) || volume24hUsd < 0))
    ) {
      throw new Error("ARD_MARKET_DATA_UNAVAILABLE");
    }

    const fdv = Number(pair.fdv);
    const marketCap = Number(pair.marketCap);

    return {
      priceUsd,
      liquidityUsd,
      volume24hUsd,
      pairAddress:
        typeof pair.pairAddress === "string" ? pair.pairAddress : "",
      pairUrl: typeof pair.url === "string" ? pair.url : "",
      dex: typeof pair.dexId === "string" ? pair.dexId : "Unknown",
      pairCount: pairs.length,
      fdv: Number.isFinite(fdv) && fdv > 0 ? fdv : null,
      marketCap:
        Number.isFinite(marketCap) && marketCap > 0
          ? marketCap
          : null,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("ARD_MARKET_PROVIDER_TIMEOUT");
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
