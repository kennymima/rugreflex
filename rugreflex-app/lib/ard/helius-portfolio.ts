import { PublicKey } from "@solana/web3.js";

export type ArdDiscoveredToken = {
  mint: string;
  name: string | null;
  symbol: string | null;
  amount: string;
  decimals: number;
  metadata: Record<string, unknown>;
};

export type ArdPortfolioResult = {
  tokens: ArdDiscoveredToken[];
  pagesRead: number;
  truncated: boolean;
};

export function normalizeSolanaAddress(address: string): string {
  return new PublicKey(address.trim()).toBase58();
}

function rawBalanceToAmount(
  balance: string | number,
  decimals: number,
): string {
  if (
    (typeof balance === "number" &&
      (!Number.isSafeInteger(balance) || balance < 0)) ||
    (typeof balance === "string" && !/^\d+$/.test(balance))
  ) {
    throw new Error("Unsafe raw token balance");
  }

  const raw = BigInt(String(balance));
  const divisor = BigInt(10) ** BigInt(decimals);
  const whole = raw / divisor;
  const fraction = (raw % divisor)
    .toString()
    .padStart(decimals, "0")
    .replace(/0+$/, "");

  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export async function discoverArdPortfolio(
  ownerAddress: string,
): Promise<ArdPortfolioResult> {
  const apiKey = process.env.HELIUS_API_KEY;
  if (!apiKey) throw new Error("Portfolio discovery is not configured.");

  const owner = normalizeSolanaAddress(ownerAddress);
  const endpoint = `https://mainnet.helius-rpc.com/?api-key=${apiKey}`;
  const tokens: ArdDiscoveredToken[] = [];
  const limit = 100;
  const maxPages = 3;
  let pagesRead = 0;
  let truncated = false;

  for (let page = 1; page <= maxPages; page++) {
    const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: `ard-portfolio-${page}`,
          method: "getAssetsByOwner",
          params: {
            ownerAddress: owner,
            page,
            limit,
            displayOptions: { showFungible: true },
          },
        }),
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });

    if (!response.ok) {
      throw new Error(`Portfolio provider returned HTTP ${response.status}.`);
    }

    const payload: unknown = await response.json();

    if (!payload || typeof payload !== "object") {
      throw new Error("Portfolio provider returned an invalid response.");
    }

    const rpcPayload = payload as {
      error?: unknown;
      result?: { items?: unknown } | null;
    };

    if (rpcPayload.error) {
      throw new Error("Portfolio provider could not complete discovery.");
    }

    if (
      !rpcPayload.result ||
      typeof rpcPayload.result !== "object" ||
      !Array.isArray(rpcPayload.result.items)
    ) {
      throw new Error("Portfolio provider returned an invalid asset list.");
    }

    pagesRead = page;
    const items = rpcPayload.result.items;

    for (const item of items) {
      const info = item?.token_info;
      if (info?.balance == null) continue;

      const decimals = Number(info.decimals ?? 0);
      if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
        continue;
      }

      let amount: string;
      try {
        amount = rawBalanceToAmount(info.balance, decimals);
      } catch {
        continue;
      }

      if (amount === "0" || typeof item?.id !== "string") continue;

      tokens.push({
        mint: item.id,
        name: item?.content?.metadata?.name ?? null,
        symbol: item?.content?.metadata?.symbol ?? null,
        amount,
        decimals,
        metadata: {
          interface: item?.interface ?? null,
          tokenStandard: info.token_program ?? null,
        },
      });
    }

    if (items.length < limit) break;
    if (page === maxPages) truncated = true;
  }

  return { tokens, pagesRead, truncated };
}
