"use client";
import RugReflexNav from "@/app/components/RugReflexNav";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { calculateRisk } from "../lib/risk";

/* =========================================================
   TYPES
   ========================================================= */

type LiquidityData = {
  status: "AVAILABLE" | "UNKNOWN";
  assessment: string;
  note: string;

  liquidityUsd?: number | null;
  pairCount?: number;
  dex?: string | null;
  pairAddress?: string | null;
  priceUsd?: number | null;
  volume24h?: number;
  marketCap?: number | null;
  fdv?: number | null;
  pairUrl?: string | null;
  intelligence?: any;
};

type TokenData = {
  id?: string;

  content?: {
    metadata?: {
      name?: string;
      symbol?: string;
      description?: string;
      image?: string;
    };
  };

  token_info?: {
    symbol?: string;
    supply?: number;
    decimals?: number;

    price_info?: {
      price_per_token?: number;
      currency?: string;
    };
  };
};

type Holder = {
  owner: string;
  amount: number;
  percentage: number | null;
};

type HolderData = {
  success: boolean;
  totalAccounts: number;
  totalHolders: number;
  totalSupply: number;
  decimals?: number;

  topHolderPercentage: number;
  top5Percentage?: number;
  top10Percentage: number;
  top20Percentage?: number;
  top50Percentage?: number;

  concentrationRisk: string;
  holders: Holder[];
};

type SecurityData = {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  mintAuthorityActive: boolean;
  freezeAuthorityActive: boolean;
};

type SecurityResponse = {
  success: boolean;
  address: string;
  security: SecurityData;
};

type DeployerFlag = {
  type: "danger" | "warning" | "positive";
  title: string;
  description: string;
};

type DeployerProfile = {
  firstObservedActivityTimestamp?: string | null;
  firstObservedActivitySignature?: string | null;
  latestActivityTimestamp?: string | null;
  latestActivitySignature?: string | null;
  walletAgeDays?: number | null;
  recentTransactionCount: number;
  incomingTransactionCount: number;
  outgoingTransactionCount: number;
  neutralTransactionCount: number;
  totalIncomingSol: number;
  totalOutgoingSol: number;
  activityIntensity: string;
  activityAssessment: string;
  evidence: string[];
};

type DeployerData = {
  address: string | null;
  solBalance: number;
  recentTransactionCount: number;
  source?: string;
  confidence?: string;
  creationSignature?: string | null;
  creationTimestamp?: string | null;
  authorityWallet?: string | null;
  authoritySource?: string | null;
  historicalCreator?: string | null;
  walletAgeDays?: number | null;
  flags: DeployerFlag[];
  evidence?: string[];
  profile?: DeployerProfile | null;
};

type RiskLevel = {
  score: number;
  label: string;
  description: string;
};

type ScanLimit = {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt?: string | null;
};

type WalletIntelligenceResult = {
  success: boolean;
  address?: string;
  solBalance?: number;
  recentTransactionCount?: number;
  walletAgeDays?: number | null;
  incomingTransactionCount?: number;
  outgoingTransactionCount?: number;
  neutralTransactionCount?: number;
  totalIncomingSol?: number;
  totalOutgoingSol?: number;
  activityIntensity?: string;
  activityAssessment?: string;
  confidence?: string;
  fundingSources?: {
    address: string;
    observedTransactionCount: number;
  }[];
  primaryObservedFundingSource?: string | null;
  tokenCreationTransactionCount?: number;
  observedProgramCount?: number;
  firstObservedActivityTimestamp?: string | null;
  latestActivityTimestamp?: string | null;
  evidence?: string[];
  limitations?: string[];
  error?: string;
};

/* =========================================================
   HELPERS
   ========================================================= */

function formatUsd(value?: number | null) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "Unknown";
  }

  if (value >= 1_000_000_000) {
    return `$${(value / 1_000_000_000).toFixed(2)}B`;
  }

  if (value >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(2)}M`;
  }

  if (value >= 1_000) {
    return `$${(value / 1_000).toFixed(2)}K`;
  }

  if (value < 1) {
    return `$${value.toLocaleString(undefined, {
      maximumFractionDigits: 8,
    })}`;
  }

  return `$${value.toLocaleString(undefined, {
    maximumFractionDigits: 2,
  })}`;
}

function formatNumber(value?: number | null) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "Unknown";
  }

  return value.toLocaleString(undefined, {
    maximumFractionDigits: 2,
  });
}

function shortenAddress(
  value?: string | null,
  start = 6,
  end = 6
) {
  if (!value) return "Unknown";

  if (value.length <= start + end + 3) {
    return value;
  }

  return `${value.slice(0, start)}...${value.slice(-end)}`;
}

/* =========================================================
   MAIN COMPONENT
   ========================================================= */

function Home() {
  const searchParams = useSearchParams();
  const radarToken = searchParams.get("token");
  const [address, setAddress] = useState("");
  const [token, setToken] = useState<TokenData | null>(null);
  const [holderData, setHolderData] =
    useState<HolderData | null>(null);
  const [securityData, setSecurityData] =
    useState<SecurityData | null>(null);
  const [deployerData, setDeployerData] =
    useState<DeployerData | null>(null);
  const [liquidityData, setLiquidityData] =
    useState<LiquidityData | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [scanLimit, setScanLimit] =
    useState<ScanLimit | null>(null);

  const [historyId, setHistoryId] =
    useState<string | null>(null);

  const [intelligenceModal, setIntelligenceModal] =
    useState<"deployer" | "ai" | "wallet" | null>(null);

  const [walletIntelligence, setWalletIntelligence] =
    useState<WalletIntelligenceResult | null>(null);
  const [walletIntelligenceLoading, setWalletIntelligenceLoading] =
    useState(false);
  const [walletIntelligenceError, setWalletIntelligenceError] =
    useState("");

  useEffect(() => {
    if (intelligenceModal !== "wallet") return;

    const walletAddress = deployerData?.address?.trim();

    if (!walletAddress) {
      setWalletIntelligence(null);
      setWalletIntelligenceError(
        "No associated deployer wallet was identified for this token."
      );
      return;
    }

    const walletAddressForRequest = walletAddress;
    let cancelled = false;

    async function loadWalletIntelligence() {
      setWalletIntelligenceLoading(true);
      setWalletIntelligenceError("");

      try {
        const response = await fetch(
          `/api/wallet?address=${encodeURIComponent(walletAddressForRequest)}`
        );

        const data =
          (await response.json()) as WalletIntelligenceResult;

        if (!response.ok || !data.success) {
          throw new Error(
            data.error || "Unable to analyze wallet"
          );
        }

        if (!cancelled) {
          setWalletIntelligence(data);
        }
      } catch (err) {
        if (!cancelled) {
          setWalletIntelligenceError(
            err instanceof Error
              ? err.message
              : "Unable to analyze wallet"
          );
          setWalletIntelligence(null);
        }
      } finally {
        if (!cancelled) {
          setWalletIntelligenceLoading(false);
        }
      }
    }

    loadWalletIntelligence();

    return () => {
      cancelled = true;
    };
  }, [intelligenceModal, deployerData?.address]);

  useEffect(() => {
    if (!radarToken) return;
    const token = radarToken.trim();
    if (token.length < 32 || token.length > 44) return;
    setAddress(token);
  }, [radarToken]);

  /* =======================================================
     SCAN TOKEN
     ======================================================= */

    async function scanToken() {
    const tokenAddress = address.trim();

    if (!tokenAddress) {
      setError("Please enter a Solana token address.");
      return;
    }

    if (
      tokenAddress.length < 32 ||
      tokenAddress.length > 44
    ) {
      setError("Invalid Solana token address.");
      return;
    }

    setLoading(true);
    setError("");

    setToken(null);
    setHolderData(null);
    setSecurityData(null);
    setLiquidityData(null);
    setDeployerData(null);

    try {
      /* ===================================================
         1. UNIFIED CORE SCAN
         Token + Market + Security
         =================================================== */

      const scanResponse = await fetch(
        `/api/scan?mint=${encodeURIComponent(tokenAddress)}`
      );

      const scanResult = await scanResponse.json();

      console.log(
        "UNIFIED SCAN API RESULT:",
        scanResult
      );

      if (!scanResponse.ok || !scanResult.success) {
        if (scanResponse.status === 429) {
          if (scanResult.scanLimit) {
            setScanLimit(scanResult.scanLimit);
          }

          if (
            scanResult.scanLimit?.userType ===
            "anonymous"
          ) {
            throw new Error(
              "You have used your 3 free scans for today. Sign up for a free account to continue with 5 scans per day."
            );
          }

          if (
            scanResult.scanLimit?.userType ===
            "registered"
          ) {
            throw new Error(
              "You have used your 5 daily scans. Upgrade to RugReflex Pro for 50 scans per day and full features."
            );
          }

          throw new Error(
            "You have reached your daily scan limit."
          );
        }

        throw new Error(
          scanResult.error ||
            "Unable to scan this token."
        );
      }

      if (scanResult.scanLimit) {
        setScanLimit(scanResult.scanLimit);
      }

      const scan = scanResult.scan;

      /* ===================================================
         2. TOKEN INFORMATION
         =================================================== */

      setToken({
        id: scan.mint,

        content: {
          metadata: {
            name: scan.token?.name,
            symbol: scan.token?.symbol,
            description:
              scan.token?.description || undefined,
            image:
              scan.token?.image || undefined,
          },
        },

        token_info: {
          symbol: scan.token?.symbol,
          supply: scan.token?.supply,
          decimals: scan.token?.decimals,

          price_info: {
            price_per_token:
              scan.market?.priceUsd ?? undefined,
            currency: "USD",
          },
        },
      });

      /* ===================================================
         3. SECURITY INFORMATION
         =================================================== */

      if (scan.security) {
        setSecurityData(scan.security);
      }

      /* ===================================================
         4. LIQUIDITY / MARKET INFORMATION
         =================================================== */

      if (scan.market) {
        const hasLiquidity =
          scan.market.pairCount > 0 &&
          scan.market.liquidityUsd !== null &&
          scan.market.liquidityUsd !== undefined;

        setLiquidityData({
          status: hasLiquidity
            ? "AVAILABLE"
            : "UNKNOWN",

          assessment: hasLiquidity
            ? "Liquidity data available."
            : "NO LIQUIDITY POOL FOUND",

          note: hasLiquidity
            ? "Market data retrieved from DexScreener."
            : "No active Solana trading pair with available liquidity data was found for this token.",

          liquidityUsd:
            scan.market.liquidityUsd ?? null,

          pairCount:
            scan.market.pairCount ?? 0,

          dex:
            scan.market.dex ?? null,

          pairAddress:
            scan.market.pairAddress ?? null,

          priceUsd:
            scan.market.priceUsd ?? null,

          volume24h:
            scan.market.volume24h ?? undefined,

          marketCap:
            scan.market.marketCap ?? null,

          fdv:
            scan.market.fdv ?? null,

          pairUrl:
            scan.market.pairUrl ?? null,

          intelligence:
            scan.liquidity?.intelligence ?? null,
        });
      }

      /* ===================================================
         5. HOLDER ANALYSIS
         =================================================== */

      if (scan.holders) {
        setHolderData(scan.holders);

        await saveScanHistory(
          tokenAddress,
          scan,
          scan.holders
        );
      }

      /* ===================================================
         6. DEPLOYER INTELLIGENCE
         =================================================== */

      if (scan.deployer) {
        setDeployerData(scan.deployer);
      }

    } catch (err) {
      console.error(
        "SCAN ERROR:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while scanning."
      );

    } finally {
      setLoading(false);
    }
  }

  async function shareScanReport() {
    if (!historyId) {
      return;
    }

    const reportUrl =
      `${window.location.origin}/history/${historyId}`;

    try {
      if (
        navigator.share &&
        typeof navigator.share === "function"
      ) {
        await navigator.share({
          title: "RugReflex Scan Report",
          text: "View this RugReflex Token Risk Intelligence report.",
          url: reportUrl,
        });
        return;
      }

      await navigator.clipboard.writeText(reportUrl);
      setCopied(true);

      setTimeout(() => {
        setCopied(false);
      }, 2500);
    } catch (shareError) {
      console.warn(
        "Report sharing cancelled or failed:",
        shareError
      );

      try {
        await navigator.clipboard.writeText(reportUrl);
        setCopied(true);

        setTimeout(() => {
          setCopied(false);
        }, 2500);
      } catch (copyError) {
        console.warn(
          "Report link copy failed:",
          copyError
        );
      }
    }
  }

  async function saveScanHistory(
    tokenAddress: string,
    scan: any,
    holders: any
  ) {
    try {
      const historyRisk = calculateRisk({
        topHolderPercentage:
          holders.topHolderPercentage || 0,

        top10Percentage:
          holders.top10Percentage || 0,

        totalHolders:
          holders.totalHolders || 0,

        mintAuthorityActive:
          scan.security?.mintAuthorityActive || false,

        freezeAuthorityActive:
          scan.security?.freezeAuthorityActive || false,

        liquidityUsd:
          scan.market?.liquidityUsd ?? null,
      });

      const reportSnapshot = {
        token: scan.token ?? null,

        market: scan.market ?? null,

        security: scan.security ?? null,

        liquidity: liquidityData ?? null,

        holders: holders ?? null,

        deployer: deployerData ?? null,

        risk: historyRisk.risk ?? null,

        riskFlags: historyRisk.flags ?? [],
      };

      const historyResponse = await fetch(
        "/api/history",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            tokenMint: tokenAddress,
            tokenName:
              scan.token?.name ?? null,
            tokenSymbol:
              scan.token?.symbol ?? null,
            riskScore:
              historyRisk.risk.score,
            riskLabel:
              historyRisk.risk.label,
            marketCap:
              scan.market?.marketCap ?? null,
            liquidityUsd:
              scan.market?.liquidityUsd ?? null,
            volume24h:
              scan.market?.volume24h ?? null,
            totalHolders:
              holders.totalHolders ?? null,
            topHolderPercentage:
              holders.topHolderPercentage ?? null,
            top10Percentage:
              holders.top10Percentage ?? null,
            mintAuthorityActive:
              scan.security?.mintAuthorityActive ?? null,
            freezeAuthorityActive:
              scan.security?.freezeAuthorityActive ?? null,
            reportSnapshot,
          }),
        }
      );

      const historyResult =
        await historyResponse.json();

      if (
        historyResponse.ok &&
        historyResult.success &&
        historyResult.history?.id
      ) {
        setHistoryId(
          historyResult.history.id
        );
      }
    } catch (historyError) {
      console.warn(
        "Scan history save failed:",
        historyError
      );
    }
  }

  /* =======================================================
     CLEAR
     ======================================================= */

  function clearScan() {
    setAddress("");
    setToken(null);
    setHolderData(null);
    setSecurityData(null);
    setLiquidityData(null);
    setDeployerData(null);
    setError("");
    setCopied(false);
  }

  /* =======================================================
     COPY ADDRESS
     ======================================================= */

  async function copyAddress() {
    if (!address) return;

    try {
      await navigator.clipboard.writeText(address);

      setCopied(true);

      setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setCopied(false);
    }
  }

  /* =======================================================
     RISK ANALYSIS
     ======================================================= */

  const riskAnalysis = holderData
    ? calculateRisk({
        topHolderPercentage:
          holderData.topHolderPercentage || 0,

        top10Percentage:
          holderData.top10Percentage || 0,

        totalHolders:
          holderData.totalHolders || 0,

        mintAuthorityActive:
          securityData?.mintAuthorityActive || false,

        freezeAuthorityActive:
          securityData?.freezeAuthorityActive || false,

        liquidityUsd:
          liquidityData?.liquidityUsd ?? null,
      })
    : null;

  const risk: RiskLevel = riskAnalysis?.risk || {
    score: 0,
    label: "NOT ANALYZED",
    description:
      "Risk analysis will appear after holder data is retrieved.",
  };

  /* =======================================================
     TOKEN DISPLAY VALUES
     ======================================================= */

  const tokenName =
    token?.content?.metadata?.name ||
    "Unknown Token";

  const tokenSymbol =
    token?.content?.metadata?.symbol ||
    token?.token_info?.symbol ||
    "UNKNOWN";

  const tokenImage =
    token?.content?.metadata?.image;

  const price =
    token?.token_info?.price_info
      ?.price_per_token;

  const currency =
    token?.token_info?.price_info?.currency ||
    "USDC";

  const marketCap =
    liquidityData?.marketCap ?? null;

  const fdv =
    liquidityData?.fdv ?? null;

  const hasSecurityWarning =
    securityData?.mintAuthorityActive ||
    securityData?.freezeAuthorityActive;

  /* =======================================================
     RENDER
     ======================================================= */

  return (
    <>
    <RugReflexNav />

      <main className="min-h-screen bg-[#100308] text-white">


      {/* ===================================================
          BACKGROUND
          =================================================== */}

      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">

        <div className="absolute left-1/2 top-[-350px] h-[750px] w-[1100px] -translate-x-1/2 rounded-full bg-[#8f1738]/20 blur-[120px]" />

        <div className="absolute bottom-[-300px] left-[-250px] h-[650px] w-[650px] rounded-full bg-[#5b1026]/20 blur-[120px]" />

        <div className="absolute right-[-250px] top-[35%] h-[550px] w-[550px] rounded-full bg-[#9f2348]/10 blur-[120px]" />

      </div>

      {/* ===================================================
          NAVBAR
          =================================================== */}

      

      {/* ===================================================
          PAGE CONTENT
          =================================================== */}

      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-6 sm:py-16">

        {/* =================================================
            HERO
            ================================================= */}

        <section className="mx-auto max-w-4xl text-center">

          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.035] px-4 py-2">

            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />

            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/45">
              Solana Intelligence
            </span>

          </div>

          <h1 className="text-5xl font-black tracking-[-0.055em] sm:text-7xl">

            Know the risk
            <br />

            <span className="text-white/35">
              before you buy.
            </span>

          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-sm leading-7 text-white/45 sm:text-base">

            RugReflex analyzes observable Solana
            blockchain and market signals to help
            you understand token risk before making
            a decision.

          </p>

        </section>

        {/* =================================================
            RUGREFLEX NAVIGATION
            ================================================= */}

        <section className="mx-auto mt-10 max-w-5xl">
  <div className="mb-5">
    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-red-300/70">
      RugReflex Intelligence
    </p>
    <h2 className="mt-2 text-xl font-semibold text-white sm:text-2xl">
      Your token intelligence workspace
    </h2>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">
      Access previous investigations, intelligence tools, advanced
      analysis and the RugReflex growth program.
    </p>
  </div>

  <div className="grid gap-4 sm:grid-cols-2">
    <a
      href="/history"
      className="group rounded-2xl border border-white/10 bg-white/[0.035] p-5 text-left transition duration-200 hover:border-red-400/30 hover:bg-white/[0.06]"
    >
      <div className="flex items-start justify-between">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-black/20 text-lg">
          📜
        </div>
        <span className="text-xs text-white/35 transition group-hover:text-red-300">
          OPEN →
        </span>
      </div>

      <h3 className="mt-5 text-base font-semibold text-white">
        Scan History
      </h3>

      <p className="mt-1 text-sm leading-6 text-white/50">
        Review previous token investigations and saved risk reports.
      </p>
    </a>

    <a
      href="/dashboard"
      className="group rounded-2xl border border-white/10 bg-white/[0.035] p-5 text-left transition duration-200 hover:border-red-400/30 hover:bg-white/[0.06]"
    >
      <div className="flex items-start justify-between">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-black/20 text-lg">
          ◈
        </div>
        <span className="text-xs text-white/35 transition group-hover:text-red-300">
          OPEN →
        </span>
      </div>

      <h3 className="mt-5 text-base font-semibold text-white">
        Intelligence Hub
      </h3>

      <p className="mt-1 text-sm leading-6 text-white/50">
        Your central workspace for token intelligence and future monitoring.
      </p>
    </a>

    <a
      href="/pro"
      className="group rounded-2xl border border-red-400/20 bg-red-950/20 p-5 text-left transition duration-200 hover:border-red-300/40 hover:bg-red-950/30"
    >
      <div className="flex items-start justify-between">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-red-400/20 bg-red-500/10 text-lg">
          ◆
        </div>
        <span className="text-xs text-red-300/70 transition group-hover:text-red-200">
          EXPLORE →
        </span>
      </div>

      <h3 className="mt-5 text-base font-semibold text-white">
        RugReflex Pro
      </h3>

      <p className="mt-1 text-sm leading-6 text-white/55">
        Advanced intelligence tools, deeper reports and higher scan limits.
      </p>
    </a>

    <a
      href="/referrals"
      className="group rounded-2xl border border-white/10 bg-white/[0.035] p-5 text-left transition duration-200 hover:border-red-400/30 hover:bg-white/[0.06]"
    >
      <div className="flex items-start justify-between">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-black/20 text-lg">
          ↗
        </div>
        <span className="text-xs text-white/35 transition group-hover:text-red-300">
          OPEN →
        </span>
      </div>

      <h3 className="mt-5 text-base font-semibold text-white">
        Refer & Earn
      </h3>

      <p className="mt-1 text-sm leading-6 text-white/50">
        Invite users to RugReflex and participate in the referral program.
      </p>
    </a>
  </div>
</section>

        {/* =================================================
            SCANNER
            ================================================= */}

        <section className="mx-auto mt-10 max-w-4xl">

          <div className="rounded-[28px] border border-white/[0.08] bg-[#250711]/90 p-2 shadow-2xl shadow-black/40">

            <div className="rounded-[22px] border border-white/[0.06] bg-[#160409] p-5 sm:p-7">

              <div className="mb-5 flex items-start justify-between gap-4">

                <div>

                  <p className="text-sm font-bold">
                    Scan a Solana token
                  </p>

                  <p className="mt-1 text-xs text-white/35">
                    Enter a token mint address to begin analysis.
                  </p>

                </div>

                <div className="hidden rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[9px] font-semibold uppercase tracking-wider text-white/35 sm:block">
                  Helius Powered
                </div>

              </div>

              {scanLimit && (
                <div className="mb-3 flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/25">
                      Free Scan Credits
                    </p>
                    <p className="mt-1 text-xs text-white/40">
                      {scanLimit.remaining} of {scanLimit.limit} scans remaining
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-black text-white/70">
                      {scanLimit.remaining}
                    </p>
                    <p className="text-[8px] uppercase tracking-wider text-white/20">
                      Remaining
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">

                <input
                  type="text"
                  value={address}
                  onChange={(e) =>
                    setAddress(e.target.value)
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      scanToken();
                    }
                  }}
                  placeholder="Enter Solana token address..."
                  className="h-14 flex-1 rounded-xl border border-white/[0.09] bg-[#0b0205] px-4 font-mono text-sm text-white outline-none transition placeholder:text-white/20 focus:border-white/25 focus:ring-2 focus:ring-white/[0.04]"
                />

                <button
                  onClick={scanToken}
                  disabled={loading}
                  className="h-14 rounded-xl bg-white px-7 font-black tracking-wide text-[#64122b] transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-[175px]"
                >

                  {loading ? (
                    <span className="flex items-center justify-center gap-2">

                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#64122b]/20 border-t-[#64122b]" />

                      SCANNING

                    </span>
                  ) : (
                    "SCAN TOKEN →"
                  )}

                </button>

              </div>

              <div className="mt-4 flex items-center justify-between">

                <p className="text-[10px] text-white/20">
                  Press Enter to scan
                </p>

                {address && (
                  <button
                    onClick={clearScan}
                    className="text-[10px] text-white/35 transition hover:text-white"
                  >
                    Clear
                  </button>
                )}

              </div>

              {error && (
                <div className="mt-5 rounded-xl border border-red-400/15 bg-red-500/[0.06] p-4">

                  <p className="text-sm font-semibold text-red-300">
                    Scan failed
                  </p>

                  <p className="mt-1 text-xs text-red-300/60">
                    {error}
                  </p>

                </div>
              )}

            </div>

          </div>

        </section>

        {/* =================================================
            RESULTS
            ================================================= */}

        {token && (
          <section className="mt-12">

            {/* =============================================
                TOKEN OVERVIEW
                ============================================= */}

            <section className="mb-8">

              <div className="rounded-3xl border border-white/[0.08] bg-[#1b050b]/80 p-5 sm:p-7">

                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">

                  <div className="flex items-center gap-4">

                    {tokenImage ? (
                      <img
                        src={tokenImage}
                        alt={tokenName}
                        className="h-16 w-16 rounded-2xl border border-white/[0.10] object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.04] text-2xl font-black">
                        {tokenSymbol.slice(0, 1)}
                      </div>
                    )}

                    <div>

                      <div className="flex flex-wrap items-center gap-2">

                        <h2 className="text-2xl font-black tracking-tight">
                          {tokenName}
                        </h2>

                        <span className="rounded-md border border-white/[0.08] bg-white/[0.05] px-2 py-1 text-[10px] font-bold text-white/45">
                          ${tokenSymbol}
                        </span>

                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-2">

                        <span className="text-xs text-white/30">
                          Scan complete

              {historyId && (
                <button
                  type="button"
                  onClick={shareScanReport}
                  className="mt-3 rounded-lg border border-red-400/30 bg-red-950/40 px-4 py-2 text-xs font-semibold tracking-wide text-white transition hover:border-red-300/50 hover:bg-red-900/50"
                >
                  {copied
                    ? "✓ REPORT LINK COPIED"
                    : "↗ SHARE REPORT"}
                </button>
              )}

              {historyId && address && (
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = `/chat?token=${encodeURIComponent(
                      address.trim()
                    )}`;
                  }}
                  className="mt-3 ml-2 rounded-lg border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-semibold tracking-wide text-white transition hover:border-white/30 hover:bg-white/[0.09]"
                >
                  ASK RUGREFLEX INTELLIGENCE →
                </button>
              )}
                        </span>

                        <span className="h-1 w-1 rounded-full bg-white/15" />

                        <button
                          onClick={copyAddress}
                          className="font-mono text-[10px] text-white/30 transition hover:text-white"
                        >
                          {copied
                            ? "Copied!"
                            : shortenAddress(
                                address,
                                7,
                                7
                              )}
                        </button>

                      </div>

                    </div>

                  </div>

                  <div className="flex flex-wrap gap-2">

                    <span className="rounded-full border border-emerald-400/15 bg-emerald-400/[0.05] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      ✓ Data Retrieved
                    </span>

                    <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/35">
                      Solana
                    </span>

                  </div>

                </div>

                {/* QUICK MARKET SNAPSHOT */}

                <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">

                    <p className="text-[10px] uppercase tracking-wider text-white/30">
                      Token Price
                    </p>

                    <p className="mt-2 text-xl font-black">
                      {formatUsd(price)}
                    </p>

                    <p className="mt-1 text-[10px] text-white/20">
                      {currency}
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">

                    <p className="text-[10px] uppercase tracking-wider text-white/30">
                      Market Cap
                    </p>

                    <p className="mt-2 text-xl font-black">
                      {formatUsd(marketCap)}
                    </p>

                    <p className="mt-1 text-[10px] text-white/20">
                      Current market estimate
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">

                    <p className="text-[10px] uppercase tracking-wider text-white/30">
                      Liquidity
                    </p>

                    <p className="mt-2 text-xl font-black">
                      {formatUsd(
                        liquidityData?.liquidityUsd
                      )}
                    </p>

                    <p className="mt-1 text-[10px] text-white/20">
                      Pool liquidity
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">

                    <p className="text-[10px] uppercase tracking-wider text-white/30">
                      Holders
                    </p>

                    <p className="mt-2 text-xl font-black">
                      {holderData
                        ? holderData.totalHolders.toLocaleString()
                        : "Unknown"}
                    </p>

                    <p className="mt-1 text-[10px] text-white/20">
                      Detected holders
                    </p>

                  </div>

                </div>

              </div>

            </section>

            {/* =============================================
                RISK INTELLIGENCE
                ============================================= */}

            {holderData && (
              <section className="mb-8">

                <div className="mb-5">

                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                    RugReflex Intelligence
                  </p>

                  <h2 className="mt-2 text-2xl font-black">
                    Observed Risk Score
                  </h2>

                </div>

                <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#1b050b]/85">

                  <div className="border-b border-white/[0.07] px-6 py-5">

                    <div className="flex items-center justify-between gap-4">

                      <div>

                        <p className="text-xs font-semibold text-white/55">
                          Risk score
                        </p>

                        <p className="mt-1 text-[11px] text-white/25">
                          Based on observable signals available during this scan.
                        </p>

                      </div>

                      <span className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-white/30">
                        MVP Analysis
                      </span>

                    </div>

                  </div>

                  <div className="grid gap-8 p-6 lg:grid-cols-[260px_1fr] lg:p-8">

                    {/* SCORE */}

                    <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-8 text-center">

                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/25">
                        Risk score
                      </p>

                      <div className="mt-3">

                        <span className="text-7xl font-black tracking-[-0.06em]">
                          {risk.score}
                        </span>

                        <span className="ml-1 text-xl text-white/20">
                          /100
                        </span>

                      </div>

                      <div className="mt-5 inline-flex rounded-full border border-white/[0.08] bg-white/[0.04] px-4 py-2">

                        <span className="text-[10px] font-black uppercase tracking-wider">
                          {risk.label}
                        </span>

                      </div>

                      <p className="mt-5 text-[11px] leading-5 text-white/25">
                        {risk.description}
                      </p>

                    </div>

                    {/* ASSESSMENT */}

                    <div>

                      <div>

                        <p className="text-sm font-bold">
                          Risk assessment
                        </p>

                        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/35">
                          The checks performed by RugReflex
                          found observable blockchain signals
                          associated with this token. This does
                          not mean the token is safe or guaranteed
                          to perform in any particular way.
                        </p>

                      </div>

                      {/* BAR */}

                      <div className="mt-7">

                        <div className="mb-2 flex justify-between text-[9px] font-bold uppercase tracking-wider text-white/25">

                          <span>Lower risk</span>

                          <span>
                            {risk.score}/100
                          </span>

                          <span>Higher risk</span>

                        </div>

                        <div className="relative h-3 overflow-hidden rounded-full bg-white/[0.06]">

                          <div
                            className={`h-full rounded-full transition-all duration-700 ${
                              risk.score < 30
                                ? "bg-emerald-400"
                                : risk.score < 60
                                ? "bg-yellow-400"
                                : risk.score < 80
                                ? "bg-orange-400"
                                : "bg-red-500"
                            }`}
                            style={{
                              width: `${Math.min(
                                Math.max(
                                  risk.score,
                                  0
                                ),
                                100
                              )}%`,
                            }}
                          />

                        </div>

                        <div className="mt-2 flex justify-between text-[9px] text-white/15">

                          <span>0</span>
                          <span>20</span>
                          <span>40</span>
                          <span>60</span>
                          <span>80</span>
                          <span>100</span>

                        </div>

                      </div>

                      {/* SCALE */}

                      <div className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-5">

                        {[
                          {
                            range: "0–20",
                            label: "LOW",
                            min: 0,
                            max: 20,
                          },
                          {
                            range: "21–40",
                            label: "MODERATE",
                            min: 21,
                            max: 40,
                          },
                          {
                            range: "41–60",
                            label: "ELEVATED",
                            min: 41,
                            max: 60,
                          },
                          {
                            range: "61–80",
                            label: "HIGH",
                            min: 61,
                            max: 80,
                          },
                          {
                            range: "81–100",
                            label: "EXTREME",
                            min: 81,
                            max: 100,
                          },
                        ].map((band) => {

                          const active =
                            risk.score >=
                              band.min &&
                            risk.score <=
                              band.max;

                          return (
                            <div
                              key={band.range}
                              className={`rounded-xl border p-3 transition ${
                                active
                                  ? "border-white/20 bg-white/[0.08]"
                                  : "border-white/[0.05] bg-white/[0.02]"
                              }`}
                            >

                              <div className="flex items-center justify-between">

                                <p className="text-[10px] font-bold">
                                  {band.range}
                                </p>

                                {active && (
                                  <span className="text-[8px] font-bold uppercase tracking-wider text-white/60">
                                    Current
                                  </span>
                                )}

                              </div>

                              <p
                                className={`mt-1 text-[9px] font-semibold uppercase tracking-wide ${
                                  active
                                    ? "text-white/75"
                                    : "text-white/25"
                                }`}
                              >
                                {band.label}
                              </p>

                            </div>
                          );
                        })}

                      </div>

                    </div>

                  </div>

                </div>

              </section>
            )}

            {/* =============================================
                RISK SIGNALS
                ============================================= */}

            {riskAnalysis && (
              <section className="mb-8">

                <div className="mb-5 flex items-end justify-between">

                  <div>

                    <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                      Intelligence
                    </p>

                    <h2 className="mt-2 text-2xl font-black">
                      Detected Risk Signals
                    </h2>

                  </div>

                  <span className="text-xs text-white/25">
                    {riskAnalysis.flags.length} signals
                  </span>

                </div>

                <div className="grid gap-3">

                  {riskAnalysis.flags.map(
                    (flag: DeployerFlag, index: number) => {

                      const isDanger =
                        flag.type === "danger";

                      const isWarning =
                        flag.type === "warning";

                      return (
                        <div
                          key={`${flag.title}-${index}`}
                          className={`rounded-2xl border p-5 ${
                            isDanger
                              ? "border-red-400/15 bg-red-500/[0.045]"
                              : isWarning
                              ? "border-yellow-400/15 bg-yellow-500/[0.035]"
                              : "border-emerald-400/15 bg-emerald-500/[0.035]"
                          }`}
                        >

                          <div className="flex items-start gap-4">

                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-sm font-black ${
                                isDanger
                                  ? "border-red-400/15 bg-red-500/[0.07] text-red-300"
                                  : isWarning
                                  ? "border-yellow-400/15 bg-yellow-500/[0.07] text-yellow-300"
                                  : "border-emerald-400/15 bg-emerald-500/[0.07] text-emerald-300"
                              }`}
                            >
                              {isDanger ||
                              isWarning
                                ? "!"
                                : "✓"}
                            </div>

                            <div className="min-w-0">

                              <p className="text-sm font-bold">
                                {flag.title}
                              </p>

                              <p className="mt-1 text-xs leading-5 text-white/35">
                                {flag.description}
                              </p>

                            </div>

                          </div>

                        </div>
                      );
                    }
                  )}

                </div>

              </section>
            )}

            {/* =============================================
                SECURITY
                ============================================= */}

            {securityData && (
              <section className="mb-8">

                <div className="mb-5">

                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                    Token Security
                  </p>

                  <h2 className="mt-2 text-2xl font-black">
                    Authority Controls
                  </h2>

                </div>

                <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#1b050b]/85">

                  <div className="flex flex-col gap-3 border-b border-white/[0.07] px-6 py-5 sm:flex-row sm:items-center sm:justify-between">

                    <div>

                      <p className="text-sm font-bold">
                        Security status
                      </p>

                      <p className="mt-1 text-xs text-white/25">
                        Mint and freeze authority controls detected during this scan.
                      </p>

                    </div>

                    <span
                      className={`w-fit rounded-full border px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider ${
                        hasSecurityWarning
                          ? "border-red-400/15 bg-red-500/[0.06] text-red-300"
                          : "border-emerald-400/15 bg-emerald-400/[0.05] text-emerald-300"
                      }`}
                    >
                      {hasSecurityWarning
                        ? "Security Warning"
                        : "Authorities Revoked"}
                    </span>

                  </div>

                  <div className="grid gap-4 p-6 lg:grid-cols-2 lg:p-8">

                    {/* MINT */}

                    <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-6">

                      <div className="flex items-start justify-between gap-4">

                        <div>

                          <p className="text-sm font-bold">
                            Mint Authority
                          </p>

                          <p className="mt-2 text-xs leading-5 text-white/30">
                            Controls whether additional
                            tokens can be minted.
                          </p>

                        </div>

                        <span
                          className={`rounded-full border px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider ${
                            securityData.mintAuthorityActive
                              ? "border-red-400/15 bg-red-500/[0.07] text-red-300"
                              : "border-emerald-400/15 bg-emerald-400/[0.05] text-emerald-300"
                          }`}
                        >
                          {securityData.mintAuthorityActive
                            ? "ACTIVE"
                            : "REVOKED"}
                        </span>

                      </div>

                      <div className="mt-5 rounded-xl border border-white/[0.05] bg-white/[0.02] p-4">

                        <p className="text-[9px] uppercase tracking-wider text-white/20">
                          Authority address
                        </p>

                        <p className="mt-2 break-all font-mono text-xs text-white/40">
                          {securityData.mintAuthority ||
                            "None — authority revoked"}
                        </p>

                      </div>

                    </div>

                    {/* FREEZE */}

                    <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-6">

                      <div className="flex items-start justify-between gap-4">

                        <div>

                          <p className="text-sm font-bold">
                            Freeze Authority
                          </p>

                          <p className="mt-2 text-xs leading-5 text-white/30">
                            Controls whether token accounts
                            can be frozen.
                          </p>

                        </div>

                        <span
                          className={`rounded-full border px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider ${
                            securityData.freezeAuthorityActive
                              ? "border-red-400/15 bg-red-500/[0.07] text-red-300"
                              : "border-emerald-400/15 bg-emerald-400/[0.05] text-emerald-300"
                          }`}
                        >
                          {securityData.freezeAuthorityActive
                            ? "ACTIVE"
                            : "REVOKED"}
                        </span>

                      </div>

                      <div className="mt-5 rounded-xl border border-white/[0.05] bg-white/[0.02] p-4">

                        <p className="text-[9px] uppercase tracking-wider text-white/20">
                          Authority address
                        </p>

                        <p className="mt-2 break-all font-mono text-xs text-white/40">
                          {securityData.freezeAuthority ||
                            "None — authority revoked"}
                        </p>

                      </div>

                    </div>

                  </div>

                  <div className="border-t border-white/[0.07] px-6 py-5">

                    <p className="text-xs text-white/35">

                      {hasSecurityWarning
                        ? "One or more token authorities remain active and should be reviewed."
                        : "No active mint or freeze authority was detected during this scan."}

                    </p>

                  </div>

                </div>

              </section>
            )}

            {/* =============================================
                MARKET INTELLIGENCE
                ============================================= */}

            {liquidityData && (
              <section className="mb-8">

                <div className="mb-5">

                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                    Market Intelligence
                  </p>

                  <h2 className="mt-2 text-2xl font-black">
                    Liquidity Analysis
                  </h2>

                </div>

                <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#1b050b]/85">

                  <div className="flex flex-col gap-3 border-b border-white/[0.07] px-6 py-5 sm:flex-row sm:items-center sm:justify-between">

                    <div>

                      <p className="text-sm font-bold">
                        Liquidity
                      </p>

                      <p className="mt-1 text-xs text-white/25">
                        Largest detected Solana trading pool.
                      </p>

                    </div>

                    <span
                      className={`w-fit rounded-full border px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider ${
                        liquidityData.status ===
                        "AVAILABLE"
                          ? "border-emerald-400/15 bg-emerald-400/[0.05] text-emerald-300"
                          : "border-yellow-400/15 bg-yellow-400/[0.05] text-yellow-300"
                      }`}
                    >
                      {liquidityData.status ===
                      "AVAILABLE"
                        ? "Liquidity Found"
                        : "Liquidity Unknown"}
                    </span>

                  </div>

                  <div className="p-6 lg:p-8">

                    <div
                      className={`rounded-2xl border p-5 ${
                        liquidityData.status ===
                        "AVAILABLE"
                          ? "border-yellow-400/15 bg-yellow-400/[0.035]"
                          : "border-red-400/15 bg-red-500/[0.04]"
                      }`}
                    >

                      <div className="flex items-start gap-4">

                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-black ${
                            liquidityData.status ===
                            "AVAILABLE"
                              ? "bg-yellow-400/[0.08] text-yellow-300"
                              : "bg-red-500/[0.08] text-red-300"
                          }`}
                        >
                          {liquidityData.status ===
                          "AVAILABLE"
                            ? "!"
                            : "?"}
                        </div>

                        <div>

                          <p className="text-sm font-bold">
                            {liquidityData.assessment}
                          </p>

                          <p className="mt-2 text-xs leading-5 text-white/35">
                            {liquidityData.note}
                          </p>

                        </div>

                      </div>

                    </div>

                    {/* METRICS */}

                    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                      <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-5">

                        <p className="text-[10px] uppercase tracking-wider text-white/25">
                          Liquidity
                        </p>

                        <p className="mt-2 text-xl font-black">
                          {formatUsd(
                            liquidityData.liquidityUsd
                          )}
                        </p>

                      </div>

                      <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-5">

                        <p className="text-[10px] uppercase tracking-wider text-white/25">
                          24h Volume
                        </p>

                        <p className="mt-2 text-xl font-black">
                          {formatUsd(
                            liquidityData.volume24h
                          )}
                        </p>

                      </div>

                      <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-5">

                        <p className="text-[10px] uppercase tracking-wider text-white/25">
                          DEX
                        </p>

                        <p className="mt-2 truncate text-xl font-black">
                          {liquidityData.dex ||
                            "Unknown"}
                        </p>

                      </div>

                      <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-5">

                        <p className="text-[10px] uppercase tracking-wider text-white/25">
                          Pairs
                        </p>

                        <p className="mt-2 text-xl font-black">
                          {liquidityData.pairCount ??
                            0}
                        </p>

                      </div>

                    </div>

                    {/* SECONDARY MARKET DATA */}

                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                      <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-5">

                        <p className="text-[10px] uppercase tracking-wider text-white/25">
                          Pool Price
                        </p>

                        <p className="mt-2 text-lg font-black">
                          {formatUsd(
                            liquidityData.priceUsd
                          )}
                        </p>

                      </div>

                      <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-5">

                        <p className="text-[10px] uppercase tracking-wider text-white/25">
                          Market Cap
                        </p>

                        <p className="mt-2 text-lg font-black">
                          {formatUsd(
                            liquidityData.marketCap
                          )}
                        </p>

                      </div>

                      <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-5">

                        <p className="text-[10px] uppercase tracking-wider text-white/25">
                          FDV
                        </p>

                        <p className="mt-2 text-lg font-black">
                          {formatUsd(
                            liquidityData.fdv
                          )}
                        </p>

                      </div>

                      <div className="rounded-2xl border border-white/[0.07] bg-[#110308]/80 p-5">

                        <p className="text-[10px] uppercase tracking-wider text-white/25">
                          Pair Address
                        </p>

                        <p className="mt-2 truncate font-mono text-xs text-white/35">
                          {shortenAddress(
                            liquidityData.pairAddress,
                            8,
                            8
                          )}
                        </p>

                      </div>

                    </div>

                    {liquidityData.intelligence && (
                      <div className="mt-6 rounded-3xl border border-white/[0.08] bg-[#110308]/80">

                        <div className="border-b border-white/[0.07] px-6 py-5">

                          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                            Liquidity Intelligence
                          </p>

                          <h3 className="mt-2 text-lg font-black">
                            Withdrawal Exposure
                          </h3>

                          <p className="mt-1 text-xs leading-5 text-white/30">
                            RugReflex evaluates observed liquidity control signals to estimate how much reported liquidity may be exposed to withdrawal. Burn-restricted liquidity represents the portion of observed pool liquidity corresponding to LP tokens verified as burned. Burned LP tokens cannot be redeemed through those LP units; this does not mean the underlying pool assets have disappeared or that the pool cannot be withdrawn through another mechanism.
                          </p>

                        </div>

                        <div className="p-6 lg:p-8">

                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">

                            <div className="rounded-2xl border border-yellow-400/[0.12] bg-yellow-400/[0.035] p-5">
                              <p className="text-[10px] uppercase tracking-wider text-white/25">
                                Potential Exposure
                              </p>
                              <p className="mt-2 text-xl font-black">
                                {formatUsd(
                                  liquidityData.intelligence.withdrawalExposure?.potentiallyExposedUsd
                                )}
                              </p>
                            </div>

                            <div className="rounded-2xl border border-emerald-400/[0.10] bg-emerald-400/[0.025] p-5">
                              <p className="text-[10px] uppercase tracking-wider text-white/25">
                                Estimated Burn-Restricted
                              </p>
                              <p className="mt-2 text-xl font-black">
                                {formatUsd(
                                  liquidityData.intelligence.withdrawalExposure?.permanentlyUnavailableUsd
                                )}
                              </p>
                            </div>

                            <div className="rounded-2xl border border-blue-400/[0.10] bg-blue-400/[0.025] p-5">
                              <p className="text-[10px] uppercase tracking-wider text-white/25">
                                Time-Locked
                              </p>
                              <p className="mt-2 text-xl font-black">
                                {formatUsd(
                                  liquidityData.intelligence.withdrawalExposure?.timeLockedUsd
                                )}
                              </p>
                            </div>

                            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
                              <p className="text-[10px] uppercase tracking-wider text-white/25">
                                Unknown
                              </p>
                              <p className="mt-2 text-xl font-black">
                                {formatUsd(
                                  liquidityData.intelligence.withdrawalExposure?.unknownUsd
                                )}
                              </p>
                            </div>

                            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
                              <p className="text-[10px] uppercase tracking-wider text-white/25">
                                Confidence
                              </p>
                              <p className="mt-2 text-xl font-black">
                                {liquidityData.intelligence.withdrawalExposure?.confidence || "UNKNOWN"}
                              </p>
                            </div>

                          </div>

                          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
                              <p className="text-[10px] uppercase tracking-wider text-white/25">
                                Pool Type
                              </p>
                              <p className="mt-2 text-lg font-black">
                                {liquidityData.intelligence.poolType || "UNKNOWN"}
                              </p>
                            </div>

                            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
                              <p className="text-[10px] uppercase tracking-wider text-white/25">
                                Lock Status
                              </p>
                              <p className="mt-2 text-lg font-black">
                                {liquidityData.intelligence.lock?.status || "UNKNOWN"}
                              </p>
                            </div>

                            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
                              <p className="text-[10px] uppercase tracking-wider text-white/25">
                                LP Burn
                              </p>
                              <p className="mt-2 text-lg font-black">
                                {liquidityData.intelligence.lpBurn?.status || "UNKNOWN"}
                              </p>
                            </div>

                            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
                              <p className="text-[10px] uppercase tracking-wider text-white/25">
                                Liquidity Risk
                              </p>
                              <p className="mt-2 text-lg font-black">
                                {liquidityData.intelligence.riskScore !== null &&
                                liquidityData.intelligence.riskScore !== undefined
                                  ? `${liquidityData.intelligence.riskScore}/100`
                                  : "UNKNOWN"}
                              </p>
                              <p className="mt-1 text-[9px] uppercase tracking-wider text-white/25">
                                {liquidityData.intelligence.riskLevel || "UNKNOWN"}
                              </p>
                            </div>

                          </div>

                          <div className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">

                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

                              <div>
                                <p className="text-[10px] uppercase tracking-wider text-white/25">
                                  Detected Pools
                                </p>
                                <p className="mt-2 text-lg font-black">
                                  {liquidityData.intelligence.pools?.length ?? 0}
                                </p>
                              </div>

                              <div>
                                <p className="text-[10px] uppercase tracking-wider text-white/25">
                                  Concentration
                                </p>
                                <p className="mt-2 text-lg font-black">
                                  {liquidityData.intelligence.liquidityConcentrationPercent !== null &&
                                  liquidityData.intelligence.liquidityConcentrationPercent !== undefined
                                    ? `${liquidityData.intelligence.liquidityConcentrationPercent}%`
                                    : "UNKNOWN"}
                                </p>
                              </div>

                              <div>
                                <p className="text-[10px] uppercase tracking-wider text-white/25">
                                  Lock Provider
                                </p>
                                <p className="mt-2 truncate text-sm font-bold">
                                  {liquidityData.intelligence.lock?.provider || "Not verified"}
                                </p>
                              </div>

                              <div>
                                <p className="text-[10px] uppercase tracking-wider text-white/25">
                                  Unlock Date
                                </p>
                                <p className="mt-2 text-sm font-bold">
                                  {liquidityData.intelligence.lock?.unlockDate || "Not verified"}
                                </p>
                              </div>

                            </div>

                          </div>

                          {Array.isArray(liquidityData.intelligence.evidence) &&
                            liquidityData.intelligence.evidence.length > 0 && (
                              <div className="mt-5">

                                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/25">
                                  Evidence
                                </p>

                                <div className="mt-3 space-y-2">

                                  {liquidityData.intelligence.evidence.map(
                                    (item: string, index: number) => (
                                      <div
                                        key={`${index}-${item}`}
                                        className="rounded-xl border border-white/[0.06] bg-white/[0.015] px-4 py-3 text-[11px] leading-5 text-white/35"
                                      >
                                        {item}
                                      </div>
                                    )
                                  )}

                                </div>

                              </div>
                            )}

                          <p className="mt-5 text-[10px] leading-5 text-white/20">
                            Potential withdrawal exposure is an intelligence estimate based on observable pool, LP, burn and lock signals. It does not prove that any specific person can withdraw the stated amount.
                          </p>

                        </div>

                      </div>
                    )}

                    {liquidityData.pairUrl && (
                      <div className="mt-5">

                        <a
                          href={
                            liquidityData.pairUrl
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center rounded-xl border border-white/[0.08] bg-white/[0.035] px-4 py-3 text-xs font-semibold text-white/60 transition hover:bg-white/[0.07] hover:text-white"
                        >
                          View Trading Pair →
                        </a>

                      </div>
                    )}

                    <p className="mt-5 text-[10px] leading-5 text-white/20">
                      Liquidity is one component of token
                      risk. Strong liquidity does not eliminate
                      other security, concentration or market
                      risks.
                    </p>

                  </div>

                </div>

              </section>
            )}

            {/* =============================================
                TOKEN INFORMATION
                ============================================= */}

            <section className="mb-8">

              <div className="mb-5">

                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                  Token
                </p>

                <h2 className="mt-2 text-2xl font-black">
                  Token Information
                </h2>

              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                  <p className="text-[10px] uppercase tracking-wider text-white/25">
                    Token Name
                  </p>

                  <p className="mt-3 truncate text-lg font-black">
                    {tokenName}
                  </p>

                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                  <p className="text-[10px] uppercase tracking-wider text-white/25">
                    Symbol
                  </p>

                  <p className="mt-3 text-lg font-black">
                    ${tokenSymbol}
                  </p>

                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                  <p className="text-[10px] uppercase tracking-wider text-white/25">
                    Total Supply
                  </p>

                  <p className="mt-3 text-lg font-black">
                    {token.token_info?.supply
                      ?.toLocaleString() ||
                      "Unknown"}
                  </p>

                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                  <p className="text-[10px] uppercase tracking-wider text-white/25">
                    Decimals
                  </p>

                  <p className="mt-3 text-lg font-black">
                    {token.token_info?.decimals ??
                      "Unknown"}
                  </p>

                </div>

              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">

                <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                  <p className="text-[10px] uppercase tracking-wider text-white/25">
                    Current Token Price
                  </p>

                  <p className="mt-2 text-2xl font-black">

                    {price !== undefined
                      ? price.toLocaleString(
                          undefined,
                          {
                            maximumFractionDigits:
                              8,
                          }
                        )
                      : "Unknown"}

                    <span className="ml-2 text-xs font-medium text-white/25">
                      {currency}
                    </span>

                  </p>

                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                  <p className="text-[10px] uppercase tracking-wider text-white/25">
                    Fully Diluted Valuation
                  </p>

                  <p className="mt-2 text-2xl font-black">
                    {formatUsd(fdv)}
                  </p>

                </div>

              </div>

            </section>

            {/* =============================================
                HOLDER ANALYSIS
                ============================================= */}

            {holderData && (
              <section className="mb-8">

                <div className="mb-5">

                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                    Distribution
                  </p>

                  <h2 className="mt-2 text-2xl font-black">
                    Holder Analysis
                  </h2>

                  <p className="mt-1 text-xs text-white/25">
                    Wallet concentration snapshot.
                  </p>

                </div>

                {/* SUMMARY */}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                  <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                    <p className="text-[10px] uppercase tracking-wider text-white/25">
                      Accounts Scanned
                    </p>

                    <p className="mt-2 text-2xl font-black">
                      {holderData.totalAccounts.toLocaleString()}
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                    <p className="text-[10px] uppercase tracking-wider text-white/25">
                      Holders Found
                    </p>

                    <p className="mt-2 text-2xl font-black">
                      {holderData.totalHolders.toLocaleString()}
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                    <p className="text-[10px] uppercase tracking-wider text-white/25">
                      Top Holder
                    </p>

                    <p className="mt-2 text-2xl font-black">
                      {holderData.topHolderPercentage}%
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-5">

                    <p className="text-[10px] uppercase tracking-wider text-white/25">
                      Top 10 Holders
                    </p>

                    <p className="mt-2 text-2xl font-black">
                      {holderData.top10Percentage}%
                    </p>

                  </div>

                </div>

                {/* CONCENTRATION */}

                <div className="mt-3 grid gap-3 lg:grid-cols-2">

                  <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-6">

                    <div className="flex items-center justify-between">

                      <p className="text-sm font-bold">
                        Largest Holder
                      </p>

                      <span className="text-xl font-black">
                        {holderData.topHolderPercentage}%
                      </span>

                    </div>

                    <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/[0.05]">

                      <div
                        className="h-full rounded-full bg-white"
                        style={{
                          width: `${Math.min(
                            holderData.topHolderPercentage,
                            100
                          )}%`,
                        }}
                      />

                    </div>

                    <p className="mt-3 text-[11px] leading-5 text-white/25">
                      Supply controlled by the largest
                      detected wallet.
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-[#1b050b]/75 p-6">

                    <div className="flex items-center justify-between">

                      <p className="text-sm font-bold">
                        Top 10 Concentration
                      </p>

                      <span className="text-xl font-black">
                        {holderData.top10Percentage}%
                      </span>

                    </div>

                    <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/[0.05]">

                      <div
                        className="h-full rounded-full bg-white"
                        style={{
                          width: `${Math.min(
                            holderData.top10Percentage,
                            100
                          )}%`,
                        }}
                      />

                    </div>

                    <p className="mt-3 text-[11px] leading-5 text-white/25">
                      Combined supply controlled by the
                      ten largest detected wallets.
                    </p>

                  </div>

                </div>

                {/* MORE DISTRIBUTION DATA */}

                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">

                    <p className="text-[9px] uppercase tracking-wider text-white/20">
                      Top 5
                    </p>

                    <p className="mt-2 text-lg font-black">
                      {holderData.top5Percentage ??
                        "N/A"}
                      {holderData.top5Percentage !==
                        undefined && "%"}
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">

                    <p className="text-[9px] uppercase tracking-wider text-white/20">
                      Top 10
                    </p>

                    <p className="mt-2 text-lg font-black">
                      {holderData.top10Percentage}%
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">

                    <p className="text-[9px] uppercase tracking-wider text-white/20">
                      Top 20
                    </p>

                    <p className="mt-2 text-lg font-black">
                      {holderData.top20Percentage ??
                        "N/A"}
                      {holderData.top20Percentage !==
                        undefined && "%"}
                    </p>

                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">

                    <p className="text-[9px] uppercase tracking-wider text-white/20">
                      Top 50
                    </p>

                    <p className="mt-2 text-lg font-black">
                      {holderData.top50Percentage ??
                        "N/A"}
                      {holderData.top50Percentage !==
                        undefined && "%"}
                    </p>

                  </div>

                </div>

                {/* TOP HOLDERS */}

                <div className="mt-8 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1b050b]/75">

                  <div className="flex flex-col gap-2 border-b border-white/[0.07] px-5 py-5 sm:flex-row sm:items-center sm:justify-between">

                    <div>

                      <h3 className="font-bold">
                        Top Holders
                      </h3>

                      <p className="mt-1 text-[11px] text-white/25">
                        Largest wallets detected during this scan.
                      </p>

                    </div>

                    <span className="text-[10px] text-white/25">
                      Showing top 20
                    </span>

                  </div>

                  <div className="overflow-x-auto">

                    <table className="w-full min-w-[650px] text-left">

                      <thead className="border-b border-white/[0.07]">

                        <tr className="text-[9px] uppercase tracking-wider text-white/25">

                          <th className="px-5 py-4">
                            Rank
                          </th>

                          <th className="px-5 py-4">
                            Wallet
                          </th>

                          <th className="px-5 py-4 text-right">
                            Amount
                          </th>

                          <th className="px-5 py-4 text-right">
                            Ownership
                          </th>

                        </tr>

                      </thead>

                      <tbody>

                        {holderData.holders
                          .slice(0, 20)
                          .map(
                            (
                              holder,
                              index
                            ) => (

                              <tr
                                key={
                                  holder.owner
                                }
                                className="border-b border-white/[0.04] transition hover:bg-white/[0.025]"
                              >

                                <td className="px-5 py-4">

                                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.04] text-[10px] font-bold text-white/45">
                                    {index + 1}
                                  </span>

                                </td>

                                <td className="px-5 py-4">

                                  <span className="font-mono text-[10px] text-white/40">

                                    {shortenAddress(
                                      holder.owner,
                                      10,
                                      8
                                    )}

                                  </span>

                                </td>

                                <td className="px-5 py-4 text-right font-mono text-[10px] text-white/50">

                                  {formatNumber(
                                    holder.amount
                                  )}

                                </td>

                                <td className="px-5 py-4 text-right">

                                  {holder.percentage !==
                                  null ? (

                                    <div className="flex items-center justify-end gap-3">

                                      <div className="hidden h-1 w-16 overflow-hidden rounded-full bg-white/[0.05] sm:block">

                                        <div
                                          className="h-full rounded-full bg-white"
                                          style={{
                                            width: `${Math.min(
                                              holder.percentage,
                                              100
                                            )}%`,
                                          }}
                                        />

                                      </div>

                                      <span className="font-mono text-[10px] text-white/50">
                                        {
                                          holder.percentage >= 0.01
                                            ? holder.percentage.toFixed(2)
                                            : holder.percentage >= 0.000001
                                              ? holder.percentage.toFixed(6)
                                              : holder.percentage.toExponential(2)
                                        }
                                        %
                                      </span>

                                    </div>

                                  ) : (
                                    <span className="text-[10px] text-white/20">
                                      N/A
                                    </span>
                                  )}

                                </td>

                              </tr>

                            )
                          )}

                      </tbody>

                    </table>

                  </div>

                </div>

              </section>
            )}

            {/* =============================================
                DEPLOYER INTELLIGENCE
                ============================================= */}

            {deployerData && (
              <section className="mt-10" id="deployer-intelligence">

                <div className="mb-6">

                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                    Wallet Intelligence
                  </p>

                  <h2 className="mt-2 text-2xl font-black tracking-tight">
                    Deployer Intelligence
                  </h2>

                  <p className="mt-2 max-w-2xl text-xs leading-5 text-white/25">
                    Analysis of the wallet associated with the
                    token creation transaction and its recent
                    blockchain activity.
                  </p>

                </div>

                <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1b050b]/65">

                  <div className="grid gap-px bg-white/[0.04] md:grid-cols-3">

                    {/* ASSOCIATED WALLET */}

                    <div className="bg-[#1b050b]/80 p-5">

                      <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/25">
                        Associated Wallet
                      </p>

                      {deployerData.address ? (
                        <p className="mt-3 font-mono text-xs text-white/65">
                          {shortenAddress(
                            deployerData.address,
                            10,
                            8
                          )}
                        </p>
                      ) : (
                        <p className="mt-3 text-xs text-white/30">
                          Not identified
                        </p>
                      )}

                      {deployerData.source && (
                        <p className="mt-2 text-[10px] text-white/20">
                          Source:{" "}
                          {deployerData.source.replace(
                            /_/g,
                            " "
                          )}
                        </p>
                      )}

                    </div>

                    {/* SOL BALANCE */}

                    <div className="bg-[#1b050b]/80 p-5">

                      <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/25">
                        SOL Balance
                      </p>

                      <p className="mt-3 font-mono text-xl font-bold text-white/70">
                        {deployerData.solBalance.toFixed(3)}
                        <span className="ml-1 text-xs text-white/25">
                          SOL
                        </span>
                      </p>

                      <p className="mt-2 text-[10px] text-white/20">
                        Current wallet balance
                      </p>

                    </div>

                    {/* RECENT ACTIVITY */}

                    <div className="bg-[#1b050b]/80 p-5">

                      <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/25">
                        Recent Activity
                      </p>

                      <p className="mt-3 font-mono text-xl font-bold text-white/70">
                        {deployerData.recentTransactionCount}
                      </p>

                      <p className="mt-2 text-[10px] text-white/20">
                        Transactions retrieved
                      </p>

                    </div>

                  </div>

                  {/* DEPLOYER WALLET PROFILE */}

                  {deployerData.profile && (
                    <div className="border-t border-white/[0.05] p-5">

                      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">

                        <div>
                          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/25">
                            Wallet Profile
                          </p>

                          <p className="mt-2 text-xs leading-5 text-white/35">
                            Behavioral intelligence derived from the deployer wallet's observed blockchain activity.
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">

                          {deployerData.confidence && (
                            <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white/45">
                              {deployerData.confidence} CONFIDENCE
                            </span>
                          )}

                          <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white/45">
                            {deployerData.profile.activityIntensity.replace(/_/g, " ")}
                          </span>

                        </div>

                      </div>

                      <div className="grid gap-px overflow-hidden rounded-xl bg-white/[0.05] sm:grid-cols-2 lg:grid-cols-4">

                        <div className="bg-[#1b050b]/80 p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            Wallet Age
                          </p>
                          <p className="mt-2 font-mono text-lg font-bold text-white/70">
                            {deployerData.profile.walletAgeDays != null
                              ? `${deployerData.profile.walletAgeDays} days`
                              : "Unknown"}
                          </p>
                          <p className="mt-1 text-[10px] text-white/20">
                            Observed activity history
                          </p>
                        </div>

                        <div className="bg-[#1b050b]/80 p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            Activity Assessment
                          </p>
                          <p className="mt-2 text-sm font-bold uppercase tracking-wide text-white/65">
                            {deployerData.profile.activityAssessment.replace(/_/g, " ")}
                          </p>
                          <p className="mt-1 text-[10px] text-white/20">
                            Current behavioral classification
                          </p>
                        </div>

                        <div className="bg-[#1b050b]/80 p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            Incoming Transactions
                          </p>
                          <p className="mt-2 font-mono text-lg font-bold text-white/70">
                            {deployerData.profile.incomingTransactionCount}
                          </p>
                          <p className="mt-1 text-[10px] text-white/20">
                            Observed in recent window
                          </p>
                        </div>

                        <div className="bg-[#1b050b]/80 p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            Outgoing Transactions
                          </p>
                          <p className="mt-2 font-mono text-lg font-bold text-white/70">
                            {deployerData.profile.outgoingTransactionCount}
                          </p>
                          <p className="mt-1 text-[10px] text-white/20">
                            Observed in recent window
                          </p>
                        </div>

                      </div>

                      <div className="mt-3 grid gap-px overflow-hidden rounded-xl bg-white/[0.05] md:grid-cols-3">

                        <div className="bg-[#1b050b]/80 p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            Incoming SOL
                          </p>
                          <p className="mt-2 font-mono text-lg font-bold text-emerald-400/75">
                            {deployerData.profile.totalIncomingSol.toFixed(6)} SOL
                          </p>
                          <p className="mt-1 text-[10px] text-white/20">
                            Total observed inflow
                          </p>
                        </div>

                        <div className="bg-[#1b050b]/80 p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            Outgoing SOL
                          </p>
                          <p className="mt-2 font-mono text-lg font-bold text-red-400/75">
                            {deployerData.profile.totalOutgoingSol.toFixed(6)} SOL
                          </p>
                          <p className="mt-1 text-[10px] text-white/20">
                            Total observed outflow
                          </p>
                        </div>

                        <div className="bg-[#1b050b]/80 p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            Neutral Transactions
                          </p>
                          <p className="mt-2 font-mono text-lg font-bold text-white/60">
                            {deployerData.profile.neutralTransactionCount}
                          </p>
                          <p className="mt-1 text-[10px] text-white/20">
                            No measurable SOL direction
                          </p>
                        </div>

                      </div>

                      <div className="mt-3 grid gap-3 md:grid-cols-2">

                        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            First Observed Activity
                          </p>
                          <p className="mt-2 text-xs text-white/55">
                            {deployerData.profile.firstObservedActivityTimestamp
                              ? new Date(
                                  Number(deployerData.profile.firstObservedActivityTimestamp) * 1000
                                ).toLocaleString()
                              : "Unknown"}
                          </p>
                          {deployerData.profile.firstObservedActivitySignature && (
                            <p className="mt-2 break-all font-mono text-[9px] text-white/20">
                              {shortenAddress(
                                deployerData.profile.firstObservedActivitySignature,
                                12,
                                10
                              )}
                            </p>
                          )}
                        </div>

                        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            Latest Observed Activity
                          </p>
                          <p className="mt-2 text-xs text-white/55">
                            {deployerData.profile.latestActivityTimestamp
                              ? new Date(
                                  Number(deployerData.profile.latestActivityTimestamp) * 1000
                                ).toLocaleString()
                              : "Unknown"}
                          </p>
                          {deployerData.profile.latestActivitySignature && (
                            <p className="mt-2 break-all font-mono text-[9px] text-white/20">
                              {shortenAddress(
                                deployerData.profile.latestActivitySignature,
                                12,
                                10
                              )}
                            </p>
                          )}
                        </div>

                      </div>

                      {deployerData.profile.evidence.length > 0 && (
                        <div className="mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">

                          <p className="mb-3 text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                            Profile Evidence
                          </p>

                          <div className="space-y-2">
                            {deployerData.profile.evidence.map(
                              (item, index) => (
                                <div
                                  key={`${item}-${index}`}
                                  className="flex gap-3 text-xs leading-5 text-white/35"
                                >
                                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-white/30" />
                                  <span>{item}</span>
                                </div>
                              )
                            )}
                          </div>

                        </div>
                      )}

                    </div>
                  )}

                  {/* INTELLIGENCE SIGNALS */}

                  {deployerData.flags.length > 0 && (
                    <div className="border-t border-white/[0.05] p-5">

                      <p className="mb-4 text-[9px] font-bold uppercase tracking-[0.18em] text-white/25">
                        Intelligence Signals
                      </p>

                      <div className="grid gap-3 md:grid-cols-2">

                        {deployerData.flags.map(
                          (flag: DeployerFlag, index: number) => {

                            const borderClass =
                              flag.type === "danger"
                                ? "border-red-500/20 bg-red-500/[0.05]"
                                : flag.type === "warning"
                                ? "border-yellow-500/20 bg-yellow-500/[0.05]"
                                : "border-emerald-500/20 bg-emerald-500/[0.05]";

                            const textClass =
                              flag.type === "danger"
                                ? "text-red-400"
                                : flag.type === "warning"
                                ? "text-yellow-400"
                                : "text-emerald-400";

                            return (
                              <div
                                key={`${flag.title}-${index}`}
                                className={`rounded-xl border p-4 ${borderClass}`}
                              >

                                <div className="flex items-center gap-2">

                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      flag.type === "danger"
                                        ? "bg-red-400"
                                        : flag.type === "warning"
                                        ? "bg-yellow-400"
                                        : "bg-emerald-400"
                                    }`}
                                  />

                                  <p
                                    className={`text-[10px] font-bold uppercase tracking-wider ${textClass}`}
                                  >
                                    {flag.title}
                                  </p>

                                </div>

                                <p className="mt-2 text-xs leading-5 text-white/35">
                                  {flag.description}
                                </p>

                              </div>
                            );
                          }
                        )}

                      </div>

                    </div>
                  )}

                  {/* CREATION TRANSACTION */}

                  {deployerData.creationSignature && (
                    <div className="border-t border-white/[0.05] px-5 py-4">

                      <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/20">
                        Creation Transaction
                      </p>

                      <p className="mt-2 break-all font-mono text-[10px] text-white/30">
                        {shortenAddress(
                          deployerData.creationSignature,
                          14,
                          10
                        )}
                      </p>

                    </div>
                  )}

                </div>

              </section>
            )}

            {/* =============================================
                RUGREFLEX INTELLIGENCE
                ============================================= */}

            <section className="mt-14" id="ai-risk-intelligence">

              <div className="mb-6">

                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
                  RugReflex Intelligence
                </p>

                <h2 className="mt-2 text-3xl font-black tracking-tight">
                  Built Intelligence
                </h2>

                <p className="mt-2 max-w-2xl text-xs leading-5 text-white/25">
                  RugReflex combines token risk analysis with
                  deployer, wallet, referral and premium intelligence.
                </p>

              </div>

              <div className="grid gap-3 md:grid-cols-3">

                {/* DEPLOYER */}

                <button
                  type="button"
                  onClick={() => setIntelligenceModal("deployer")}
                  className="relative w-full overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1b050b]/65 p-6 text-left transition hover:border-red-400/30 hover:bg-[#240711]/75"
                >

                  <span className="absolute right-5 top-5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-white/40">
                    Available
                  </span>

                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-sm">
                    D
                  </div>

                  <h3 className="mt-5 font-bold">
                    Deployer Intelligence
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-white/25">
                    Analyze the wallet associated with token creation
                    and its recent blockchain activity.
                  </p>

                </button>

                {/* AI RISK */}

                <button
                  type="button"
                  onClick={() => setIntelligenceModal("ai")}
                  className="relative w-full overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1b050b]/65 p-6 text-left transition hover:border-red-400/30 hover:bg-[#240711]/75"
                >

                  <span className="absolute right-5 top-5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-white/40">
                    Available
                  </span>

                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-sm">
                    AI
                  </div>

                  <h3 className="mt-5 font-bold">
                    AI Risk Intelligence
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-white/25">
                    Turn blockchain and market signals into
                    clear, explainable risk intelligence.
                  </p>

                </button>

                {/* WALLET */}

                <button
                  type="button"
                  onClick={() => setIntelligenceModal("wallet")}
                  className="relative w-full overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1b050b]/65 p-6 text-left transition hover:border-red-400/30 hover:bg-[#240711]/75"
                >

                  <span className="absolute right-5 top-5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-white/40">
                    Available
                  </span>

                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-sm">
                    W
                  </div>

                  <h3 className="mt-5 font-bold">
                    Wallet Intelligence
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-white/25">
                    Explore wallet intelligence and relationships
                    across token ecosystems.
                  </p>

                </button>

              </div>

            </section>

            {/* =============================================
                INTELLIGENCE MODAL
                ============================================= */}

            {intelligenceModal && (
              <div
                className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md"
                role="dialog"
                aria-modal="true"
                aria-label="RugReflex Intelligence"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) {
                    setIntelligenceModal(null);
                  }
                }}
              >
                <div className="my-6 w-full max-w-3xl overflow-hidden rounded-3xl border border-red-400/15 bg-[#120309] shadow-[0_30px_100px_rgba(0,0,0,0.65)]">

                  {/* MODAL HEADER */}

                  <div className="border-b border-white/[0.07] bg-gradient-to-r from-[#2b0712] via-[#18050b] to-[#100308] p-6 sm:p-7">

                    <div className="flex items-start justify-between gap-5">

                      <div>
                        <p className="text-[9px] font-black uppercase tracking-[0.24em] text-red-300/60">
                          RugReflex Intelligence
                        </p>

                        <h2 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
                          {intelligenceModal === "deployer"
                            ? "Deployer Intelligence"
                            : intelligenceModal === "wallet"
                            ? "Wallet Intelligence"
                            : "AI Risk Intelligence"}
                        </h2>

                        <p className="mt-2 max-w-xl text-xs leading-5 text-white/50">
                          {intelligenceModal === "deployer"
                            ? "Observed intelligence from the wallet associated with this token's creation."
                            : intelligenceModal === "wallet"
                            ? "Observed blockchain intelligence for the associated wallet."
                            : "Explainable risk intelligence built from the existing RugReflex token analysis."}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIntelligenceModal(null)}
                        aria-label="Close intelligence"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-lg text-white/60 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
                      >
                        ×
                      </button>

                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-2">

                      <span className="rounded-full border border-red-400/20 bg-red-400/[0.06] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-red-300/80">
                        {tokenSymbol}
                      </span>

                      <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white/45">
                        {tokenName}
                      </span>

                      {riskAnalysis && (
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white/45">
                          Risk {risk.score}/100
                        </span>
                      )}

                    </div>

                  </div>

                  {/* MODAL BODY */}

                  <div className="max-h-[70vh] overflow-y-auto p-5 sm:p-7">

                    {/* AI RISK */}

                    {intelligenceModal === "ai" && (
                      <div className="space-y-4">

                        <div className="grid gap-3 sm:grid-cols-3">

                          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                              Risk Score
                            </p>
                            <p className="mt-2 text-3xl font-black text-white">
                              {risk.score}
                              <span className="text-sm text-white/30">
                                /100
                              </span>
                            </p>
                            <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-red-300/70">
                              {risk.label}
                            </p>
                          </div>

                          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                              Holders
                            </p>
                            <p className="mt-2 text-2xl font-black text-white">
                              {holderData
                                ? holderData.totalHolders.toLocaleString()
                                : "—"}
                            </p>
                            <p className="mt-1 text-[10px] text-white/35">
                              Observed holders
                            </p>
                          </div>

                          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                              Liquidity
                            </p>
                            <p className="mt-2 text-2xl font-black text-white">
                              {formatUsd(liquidityData?.liquidityUsd)}
                            </p>
                            <p className="mt-1 text-[10px] text-white/35">
                              Observed liquidity
                            </p>
                          </div>

                        </div>

                        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">

                          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                            Risk Assessment
                          </p>

                          <p className="mt-3 text-sm leading-6 text-white/70">
                            {risk.description}
                          </p>

                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">

                          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                              Holder Concentration
                            </p>

                            <div className="mt-4 space-y-3">

                              <div className="flex items-center justify-between text-xs">
                                <span className="text-white/45">
                                  Top holder
                                </span>
                                <span className="font-bold text-white">
                                  {holderData
                                    ? `${holderData.topHolderPercentage}%`
                                    : "—"}
                                </span>
                              </div>

                              <div className="flex items-center justify-between text-xs">
                                <span className="text-white/45">
                                  Top 10
                                </span>
                                <span className="font-bold text-white">
                                  {holderData
                                    ? `${holderData.top10Percentage}%`
                                    : "—"}
                                </span>
                              </div>

                            </div>
                          </div>

                          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                              Authority Status
                            </p>

                            <div className="mt-4 space-y-3">

                              <div className="flex items-center justify-between text-xs">
                                <span className="text-white/45">
                                  Mint authority
                                </span>
                                <span className={
                                  securityData?.mintAuthorityActive
                                    ? "font-bold text-red-400"
                                    : "font-bold text-emerald-400"
                                }>
                                  {securityData?.mintAuthorityActive
                                    ? "ACTIVE"
                                    : "NOT ACTIVE"}
                                </span>
                              </div>

                              <div className="flex items-center justify-between text-xs">
                                <span className="text-white/45">
                                  Freeze authority
                                </span>
                                <span className={
                                  securityData?.freezeAuthorityActive
                                    ? "font-bold text-red-400"
                                    : "font-bold text-emerald-400"
                                }>
                                  {securityData?.freezeAuthorityActive
                                    ? "ACTIVE"
                                    : "NOT ACTIVE"}
                                </span>
                              </div>

                            </div>
                          </div>

                        </div>

                        {liquidityData?.intelligence && (
                          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">

                            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                              Liquidity Intelligence
                            </p>

                            <div className="mt-4 grid gap-3 sm:grid-cols-3">

                              <div>
                                <p className="text-[10px] text-white/35">
                                  Pool type
                                </p>
                                <p className="mt-1 text-sm font-bold text-white/75">
                                  {liquidityData.intelligence.poolType || "UNKNOWN"}
                                </p>
                              </div>

                              <div>
                                <p className="text-[10px] text-white/35">
                                  Lock status
                                </p>
                                <p className="mt-1 text-sm font-bold text-white/75">
                                  {liquidityData.intelligence.lock?.status || "UNKNOWN"}
                                </p>
                              </div>

                              <div>
                                <p className="text-[10px] text-white/35">
                                  LP burn
                                </p>
                                <p className="mt-1 text-sm font-bold text-white/75">
                                  {liquidityData.intelligence.lpBurn?.status || "UNKNOWN"}
                                </p>
                              </div>

                            </div>

                          </div>
                        )}

                      </div>
                    )}

                    {/* DEPLOYER */}

                    {intelligenceModal === "deployer" && (
                      <div className="space-y-4">

                        {!deployerData ? (
                          <div className="rounded-2xl border border-yellow-400/15 bg-yellow-400/[0.04] p-6">
                            <p className="text-sm font-bold text-yellow-300/80">
                              Deployer intelligence unavailable
                            </p>
                            <p className="mt-2 text-xs leading-5 text-white/45">
                              RugReflex could not identify an associated deployer wallet for this scan.
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className="grid gap-3 sm:grid-cols-3">

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                                  Associated Wallet
                                </p>
                                <p className="mt-3 break-all font-mono text-xs text-white/70">
                                  {deployerData.address || "Not identified"}
                                </p>
                              </div>

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                                  SOL Balance
                                </p>
                                <p className="mt-3 text-2xl font-black text-white">
                                  {deployerData.solBalance.toFixed(3)}
                                  <span className="ml-1 text-xs text-white/30">
                                    SOL
                                  </span>
                                </p>
                              </div>

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                                  Recent Activity
                                </p>
                                <p className="mt-3 text-2xl font-black text-white">
                                  {deployerData.recentTransactionCount}
                                </p>
                                <p className="mt-1 text-[10px] text-white/35">
                                  Transactions retrieved
                                </p>
                              </div>

                            </div>

                            {deployerData.profile && (
                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">

                                <div className="flex flex-wrap items-center justify-between gap-3">

                                  <div>
                                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                                      Wallet Profile
                                    </p>
                                    <p className="mt-2 text-xs text-white/45">
                                      Behavioral intelligence from observed blockchain activity.
                                    </p>
                                  </div>

                                  <div className="flex flex-wrap gap-2">

                                    {deployerData.confidence && (
                                      <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white/50">
                                        {deployerData.confidence} CONFIDENCE
                                      </span>
                                    )}

                                    <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white/50">
                                      {deployerData.profile.activityIntensity.replace(/_/g, " ")}
                                    </span>

                                  </div>

                                </div>

                                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                                  <div className="rounded-xl bg-black/20 p-4">
                                    <p className="text-[9px] uppercase tracking-wider text-white/30">
                                      Wallet Age
                                    </p>
                                    <p className="mt-2 font-bold text-white/75">
                                      {deployerData.profile.walletAgeDays != null
                                        ? `${deployerData.profile.walletAgeDays} days`
                                        : "Unknown"}
                                    </p>
                                  </div>

                                  <div className="rounded-xl bg-black/20 p-4">
                                    <p className="text-[9px] uppercase tracking-wider text-white/30">
                                      Assessment
                                    </p>
                                    <p className="mt-2 text-xs font-bold uppercase text-white/70">
                                      {deployerData.profile.activityAssessment.replace(/_/g, " ")}
                                    </p>
                                  </div>

                                  <div className="rounded-xl bg-black/20 p-4">
                                    <p className="text-[9px] uppercase tracking-wider text-white/30">
                                      Incoming
                                    </p>
                                    <p className="mt-2 font-bold text-white/75">
                                      {deployerData.profile.incomingTransactionCount}
                                    </p>
                                  </div>

                                  <div className="rounded-xl bg-black/20 p-4">
                                    <p className="text-[9px] uppercase tracking-wider text-white/30">
                                      Outgoing
                                    </p>
                                    <p className="mt-2 font-bold text-white/75">
                                      {deployerData.profile.outgoingTransactionCount}
                                    </p>
                                  </div>

                                </div>

                                <div className="mt-3 grid gap-3 sm:grid-cols-3">

                                  <div className="rounded-xl bg-black/20 p-4">
                                    <p className="text-[9px] uppercase tracking-wider text-white/30">
                                      Incoming SOL
                                    </p>
                                    <p className="mt-2 font-mono text-sm font-bold text-emerald-400/80">
                                      {deployerData.profile.totalIncomingSol.toFixed(6)}
                                    </p>
                                  </div>

                                  <div className="rounded-xl bg-black/20 p-4">
                                    <p className="text-[9px] uppercase tracking-wider text-white/30">
                                      Outgoing SOL
                                    </p>
                                    <p className="mt-2 font-mono text-sm font-bold text-red-400/80">
                                      {deployerData.profile.totalOutgoingSol.toFixed(6)}
                                    </p>
                                  </div>

                                  <div className="rounded-xl bg-black/20 p-4">
                                    <p className="text-[9px] uppercase tracking-wider text-white/30">
                                      Neutral
                                    </p>
                                    <p className="mt-2 font-mono text-sm font-bold text-white/65">
                                      {deployerData.profile.neutralTransactionCount}
                                    </p>
                                  </div>

                                </div>

                              </div>
                            )}

                            {deployerData.flags.length > 0 && (
                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">

                                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                                  Intelligence Signals
                                </p>

                                <div className="mt-4 grid gap-3 sm:grid-cols-2">

                                  {deployerData.flags.map(
                                    (flag: DeployerFlag, index: number) => (
                                      <div
                                        key={`${flag.title}-${index}`}
                                        className={
                                          flag.type === "danger"
                                            ? "rounded-xl border border-red-500/20 bg-red-500/[0.05] p-4"
                                            : flag.type === "warning"
                                            ? "rounded-xl border border-yellow-500/20 bg-yellow-500/[0.05] p-4"
                                            : "rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4"
                                        }
                                      >
                                        <p className={
                                          flag.type === "danger"
                                            ? "text-[10px] font-bold uppercase tracking-wider text-red-400"
                                            : flag.type === "warning"
                                            ? "text-[10px] font-bold uppercase tracking-wider text-yellow-400"
                                            : "text-[10px] font-bold uppercase tracking-wider text-emerald-400"
                                        }>
                                          {flag.title}
                                        </p>
                                        <p className="mt-2 text-xs leading-5 text-white/45">
                                          {flag.description}
                                        </p>
                                      </div>
                                    )
                                  )}

                                </div>

                              </div>
                            )}
                          </>
                        )}

                      </div>
                    )}

                    {/* WALLET */}

                    {intelligenceModal === "wallet" && (
                      <div className="space-y-4">

                        {walletIntelligenceLoading && (
                          <div className="rounded-2xl border border-red-400/10 bg-red-400/[0.03] p-8 text-center">
                            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-red-400" />
                            <p className="mt-4 text-xs font-bold uppercase tracking-wider text-white/50">
                              Analyzing associated wallet...
                            </p>
                          </div>
                        )}

                        {!walletIntelligenceLoading && walletIntelligenceError && (
                          <div className="rounded-2xl border border-yellow-400/15 bg-yellow-400/[0.04] p-6">
                            <p className="text-sm font-bold text-yellow-300/80">
                              Wallet intelligence unavailable
                            </p>
                            <p className="mt-2 text-xs leading-5 text-white/45">
                              {walletIntelligenceError}
                            </p>
                          </div>
                        )}

                        {!walletIntelligenceLoading && walletIntelligence && (
                          <>
                            <div className="grid gap-3 sm:grid-cols-3">

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] uppercase tracking-[0.18em] text-white/35">
                                  SOL Balance
                                </p>
                                <p className="mt-3 text-2xl font-black text-white">
                                  {walletIntelligence.solBalance?.toLocaleString(undefined, {
                                    maximumFractionDigits: 4,
                                  }) ?? "—"}
                                  <span className="ml-1 text-xs text-white/30">
                                    SOL
                                  </span>
                                </p>
                              </div>

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] uppercase tracking-[0.18em] text-white/35">
                                  Recent Activity
                                </p>
                                <p className="mt-3 text-2xl font-black text-white">
                                  {walletIntelligence.recentTransactionCount ?? "—"}
                                </p>
                                <p className="mt-1 text-[10px] text-white/35">
                                  Transactions observed
                                </p>
                              </div>

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] uppercase tracking-[0.18em] text-white/35">
                                  Confidence
                                </p>
                                <p className="mt-3 text-lg font-black uppercase text-white/75">
                                  {walletIntelligence.confidence || "—"}
                                </p>
                                <p className="mt-1 text-[10px] text-white/35">
                                  Analysis confidence
                                </p>
                              </div>

                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] uppercase tracking-[0.18em] text-white/35">
                                  Activity Assessment
                                </p>
                                <p className="mt-3 text-sm font-bold uppercase tracking-wide text-white/75">
                                  {walletIntelligence.activityAssessment?.replace(/_/g, " ") || "—"}
                                </p>
                              </div>

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] uppercase tracking-[0.18em] text-white/35">
                                  Wallet Age
                                </p>
                                <p className="mt-3 text-sm font-bold text-white/75">
                                  {walletIntelligence.walletAgeDays != null
                                    ? `${walletIntelligence.walletAgeDays} days`
                                    : "Unknown"}
                                </p>
                              </div>

                            </div>

                            <div className="grid gap-3 sm:grid-cols-3">

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] uppercase tracking-wider text-white/30">
                                  Incoming SOL
                                </p>
                                <p className="mt-2 font-mono text-sm font-bold text-emerald-400/80">
                                  {walletIntelligence.totalIncomingSol?.toFixed(6) ?? "—"}
                                </p>
                              </div>

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] uppercase tracking-wider text-white/30">
                                  Outgoing SOL
                                </p>
                                <p className="mt-2 font-mono text-sm font-bold text-red-400/80">
                                  {walletIntelligence.totalOutgoingSol?.toFixed(6) ?? "—"}
                                </p>
                              </div>

                              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                <p className="text-[9px] uppercase tracking-wider text-white/30">
                                  Neutral Transactions
                                </p>
                                <p className="mt-2 font-mono text-sm font-bold text-white/65">
                                  {walletIntelligence.neutralTransactionCount ?? "—"}
                                </p>
                              </div>

                            </div>

                            {walletIntelligence.evidence &&
                              walletIntelligence.evidence.length > 0 && (
                                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
                                  <p className="text-[9px] uppercase tracking-[0.18em] text-white/35">
                                    Observed Evidence
                                  </p>

                                  <div className="mt-4 space-y-2">
                                    {walletIntelligence.evidence.map(
                                      (item, index) => (
                                        <div
                                          key={`${item}-${index}`}
                                          className="flex gap-3 text-xs leading-5 text-white/50"
                                        >
                                          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-red-400/60" />
                                          <span>{item}</span>
                                        </div>
                                      )
                                    )}
                                  </div>
                                </div>
                              )}

                            {walletIntelligence.limitations &&
                              walletIntelligence.limitations.length > 0 && (
                                <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-5">
                                  <p className="text-[9px] uppercase tracking-[0.18em] text-white/30">
                                    Analysis Limitations
                                  </p>

                                  <div className="mt-3 space-y-2">
                                    {walletIntelligence.limitations.map(
                                      (item, index) => (
                                        <p
                                          key={`${item}-${index}`}
                                          className="text-xs leading-5 text-white/35"
                                        >
                                          {item}
                                        </p>
                                      )
                                    )}
                                  </div>
                                </div>
                              )}
                          </>
                        )}

                      </div>
                    )}

                  </div>

                  {/* MODAL FOOTER */}

                  <div className="flex flex-col gap-3 border-t border-white/[0.07] bg-black/20 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">

                    <p className="text-[10px] leading-4 text-white/30">
                      Intelligence is based on observed blockchain and market data.
                    </p>

                    <button
                      type="button"
                      onClick={() => setIntelligenceModal(null)}
                      className="rounded-xl border border-white/10 bg-white/[0.04] px-5 py-2.5 text-xs font-bold text-white/75 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
                    >
                      CLOSE
                    </button>

                  </div>

                </div>
              </div>
            )}

            {/* =============================================
                GROWTH
                ============================================= */}

            <section className="mt-8 grid gap-3 lg:grid-cols-2">

              {/* REFERRAL */}

              <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-br from-[#2b0813] to-[#160409] p-7">

                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">
                  RugReflex Growth
                </p>

                <h2 className="mt-3 text-2xl font-black">
                  Referral System
                </h2>

                <p className="mt-3 max-w-lg text-xs leading-6 text-white/30">
                  Invite other users and earn rewards through
                  the RugReflex referral program.
                </p>

                <a
                  href="/referrals"
                  className="mt-6 inline-flex rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-white/40 transition hover:border-red-400/20 hover:text-red-300"
                >
                  Open Referrals →
                </a>

              </div>

              {/* PRO */}

              <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-br from-[#2b0813] to-[#160409] p-7">

                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">
                  Premium Intelligence
                </p>

                <h2 className="mt-3 text-2xl font-black">
                  RugReflex Pro
                </h2>

                <p className="mt-3 max-w-lg text-xs leading-6 text-white/30">
                  Unlock higher scan limits, advanced intelligence,
                  deeper reports and professional RugReflex tools.
                </p>

                <a
                  href="/pro"
                  className="mt-6 inline-flex rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-white/40 transition hover:border-red-400/20 hover:text-red-300"
                >
                  Explore Pro →
                </a>

              </div>

            </section>

            {/* =============================================
                DISCLAIMER
                ============================================= */}

            <section className="mt-8 rounded-2xl border border-yellow-400/10 bg-yellow-400/[0.025] p-5">

              <div className="flex items-start gap-3">

                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-yellow-400/10 bg-yellow-400/[0.04] text-xs text-yellow-300">
                  !
                </div>

                <div>

                  <p className="text-xs font-bold text-white/60">
                    Important
                  </p>

                  <p className="mt-1 text-[11px] leading-5 text-white/25">
                    RugReflex provides observed blockchain
                    and market risk analysis. Scores and signals
                    are not guarantees of safety, future
                    performance or token outcomes. Always
                    conduct your own research.
                  </p>

                </div>

              </div>

            </section>

          </section>
        )}

        {/* =================================================
            EMPTY STATE
            ================================================= */}

        {!token &&
          !loading &&
          !error && (
            <section className="mx-auto mt-16 max-w-4xl">

              <div className="mb-7 text-center">

                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/20">
                  How RugReflex Works
                </p>

              </div>

              <div className="grid gap-3 sm:grid-cols-3">

                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6">

                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-[10px] font-bold">
                    01
                  </div>

                  <h3 className="mt-5 font-bold">
                    Enter token
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-white/25">
                    Paste any Solana token mint address
                    into the scanner.
                  </p>

                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6">

                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-[10px] font-bold">
                    02
                  </div>

                  <h3 className="mt-5 font-bold">
                    Analyze
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-white/25">
                    RugReflex retrieves token, holder,
                    liquidity and security signals.
                  </p>

                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6">

                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-[10px] font-bold">
                    03
                  </div>

                  <h3 className="mt-5 font-bold">
                    Assess risk
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-white/25">
                    Review observed risk signals before
                    making your own decision.
                  </p>

                </div>

              </div>

            </section>
          )}

      </div>

      {/* ===================================================
          FOOTER
          =================================================== */}



    </main>
    </>
  );
}
      <Home />

export default function ScanPage() {
  return (
    <Suspense fallback={null}>
      <Home />
    </Suspense>
  );
}
