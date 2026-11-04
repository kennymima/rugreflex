import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverArdPortfolio } from "@/lib/ard/helius-portfolio";

const OWNER = "11111111111111111111111111111111";
const MINT = "So11111111111111111111111111111111111111112";

afterEach(() => {
  delete process.env.HELIUS_API_KEY;
  vi.unstubAllGlobals();
});

describe("discoverArdPortfolio", () => {
  it("rejects when the Helius API key is missing", async () => {
    await expect(discoverArdPortfolio(OWNER)).rejects.toThrow(
      "Portfolio discovery is not configured.",
    );
  });

  it("preserves precision for large string balances", async () => {
    process.env.HELIUS_API_KEY = "test-api-key";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        result: {
          items: [{
            id: MINT,
            token_info: { balance: "9007199254740993000", decimals: 2 },
          }],
        },
      }), { status: 200 }),
    ));

    const result = await discoverArdPortfolio(OWNER);
    expect(result.tokens[0].amount).toBe("90071992547409930");
    expect(result.pagesRead).toBe(1);
    expect(result.truncated).toBe(false);
  });

  it("skips unsafe JavaScript numeric balances", async () => {
    process.env.HELIUS_API_KEY = "test-api-key";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        result: {
          items: [{
            id: MINT,
            token_info: { balance: 9007199254740992, decimals: 0 },
          }],
        },
      }), { status: 200 }),
    ));

    const result = await discoverArdPortfolio(OWNER);
    expect(result.tokens).toHaveLength(0);
    expect(result.pagesRead).toBe(1);
  });

  it("rejects malformed provider responses instead of reporting an empty wallet", async () => {
    process.env.HELIUS_API_KEY = "test-api-key";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ result: {} }), { status: 200 }),
    ));

    await expect(discoverArdPortfolio(OWNER)).rejects.toThrow(
      "Portfolio provider returned an invalid asset list.",
    );
  });
});
