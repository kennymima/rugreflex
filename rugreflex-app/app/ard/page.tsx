"use client";

import { useCallback, useEffect, useState } from "react";
import RugReflexNav from "@/app/components/RugReflexNav";

type Snapshot = {
  token_amount: number | string;
  token_decimals: number;
  observed_at: string;
};

type Asset = {
  id: string;
  token_mint: string;
  token_name: string | null;
  token_symbol: string | null;
  tracking_mode: string;
  is_active: boolean;
  ard_balance_snapshots?: Snapshot[];
};

type Wallet = {
  id: string;
  address: string;
  wallet_mode: string;
  verification_status: string;
  is_active: boolean;
  created_at: string;
  ard_assets?: Asset[];
};

export default function ARDPage() {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [ruleAsset, setRuleAsset] = useState("");
  const [threshold, setThreshold] = useState("-20");
  const [windowSeconds, setWindowSeconds] = useState("300");
  const [cooldown, setCooldown] = useState("300");
  const [savingRule, setSavingRule] = useState(false);
  const [ruleMessage, setRuleMessage] = useState("");
  const [ruleError, setRuleError] = useState("");

  const loadWallets = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/ard/wallets", {
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load ARD wallets.");
      }

      setWallets(result.wallets || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load ARD wallets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWallets();
  }, [loadWallets]);

  const registerWallet = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRegistering(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/ard/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: address.trim() }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Wallet registration failed.");
      }

      setMessage(
        `Wallet registered. ${result.discoveredTokenCount ?? 0} token assets discovered.`
      );
      setAddress("");
      await loadWallets();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet registration failed.");
    } finally {
      setRegistering(false);
    }
  };

  const createRule = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingRule(true);
    setRuleMessage("");
    setRuleError("");

    try {
      const response = await fetch("/api/ard/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asset_id: ruleAsset,
          rule_name: `Liquidity drop ${threshold}%`,
          operator: "lte",
          threshold_value: Number(threshold),
          evaluation_window_seconds: Number(windowSeconds),
          cooldown_seconds: Number(cooldown),
          trigger_once: true,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to create protection rule.");
      }

      setRuleMessage(
        `Protection rule created. Baseline liquidity: $${Number(
          result.baseline.liquidityUsd
        ).toLocaleString(undefined, { maximumFractionDigits: 2 })}.`
      );
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : "Unable to create protection rule.");
    } finally {
      setSavingRule(false);
    }
  };

  const assets = wallets.flatMap((wallet) =>
    (wallet.ard_assets || []).map((asset) => ({
      ...asset,
      walletAddress: wallet.address,
    }))
  );

  return (
    <main className="min-h-screen bg-[#100307] text-white">
      <RugReflexNav />

      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-red-400">
              RugReflex Security
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Anti-Rug Detective
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
              Monitor watch-only Solana wallets, discover token holdings and
              configure liquidity-protection alerts.
            </p>
          </div>
          <a
            href="/dashboard"
            className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-gray-300 transition hover:border-red-500/50 hover:text-white"
          >
            ← Back to Dashboard
          </a>
        </div>

        <section className="mb-8 grid gap-4 sm:grid-cols-3">
          {[
            { label: "Registered wallets", value: wallets.length },
            { label: "Discovered assets", value: assets.length },
            { label: "Monitoring mode", value: "Watch-only" },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-white/10 bg-white/[0.035] p-5"
            >
              <p className="text-xs uppercase tracking-wider text-gray-500">
                {item.label}
              </p>
              <p className="mt-3 text-2xl font-semibold">{item.value}</p>
            </div>
          ))}
        </section>

        <section className="mb-8 rounded-2xl border border-white/10 bg-white/[0.035] p-6">
          <div className="mb-5">
            <h2 className="text-lg font-semibold">Register a wallet</h2>
            <p className="mt-1 text-sm text-gray-400">
              Add a public Solana address to discover its fungible token
              balances. No private key or seed phrase is required.
            </p>
          </div>

          <form onSubmit={registerWallet} className="flex flex-col gap-3 sm:flex-row">
            <input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Enter Solana wallet address"
              aria-label="Solana wallet address"
              required
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm outline-none transition placeholder:text-gray-600 focus:border-red-500/60"
            />
            <button
              type="submit"
              disabled={registering}
              className="rounded-xl bg-red-600 px-6 py-3 text-sm font-semibold transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {registering ? "Registering…" : "Register & Discover"}
            </button>
          </form>

          <p className="mt-3 text-xs text-gray-500">
            Watch-only registration does not verify wallet ownership and does
            not authorize transactions.
          </p>
        </section>

        {message && (
          <div className="mb-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            {message}
          </div>
        )}
        {error && (
          <div className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        <section className="mb-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">Wallets & discovered assets</h2>
              <p className="mt-1 text-sm text-gray-500">
                Portfolio records returned by your existing ARD wallet API.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadWallets()}
              disabled={loading}
              className="rounded-lg border border-white/10 px-4 py-2 text-xs text-gray-300 transition hover:border-red-500/50 disabled:opacity-50"
            >
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-white/10 p-8 text-center text-sm text-gray-500">
              Loading ARD records…
            </div>
          ) : wallets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center">
              <p className="font-medium text-gray-300">No wallets registered yet</p>
              <p className="mt-2 text-sm text-gray-500">
                Register a public Solana wallet above to begin portfolio discovery.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {wallets.map((wallet) => (
                <div
                  key={wallet.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.025] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-all font-mono text-sm text-gray-200">
                        {wallet.address}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {wallet.wallet_mode} · {wallet.verification_status}
                      </p>
                    </div>
                    <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
                      Watch-only
                    </span>
                  </div>

                  <div className="mt-5 border-t border-white/10 pt-4">
                    <p className="mb-3 text-xs uppercase tracking-wider text-gray-500">
                      Discovered assets ({wallet.ard_assets?.length || 0})
                    </p>

                    {!wallet.ard_assets?.length ? (
                      <p className="text-sm text-gray-500">No token assets discovered.</p>
                    ) : (
                      <div className="space-y-2">
                        {wallet.ard_assets.map((asset) => {
                          const latest = [...(asset.ard_balance_snapshots || [])]
                            .sort(
                              (a, b) =>
                                new Date(b.observed_at).getTime() -
                                new Date(a.observed_at).getTime()
                            )[0];

                          return (
                            <div
                              key={asset.id}
                              className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-black/20 p-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-gray-200">
                                  {asset.token_name || "Unknown token"}
                                  {asset.token_symbol ? ` (${asset.token_symbol})` : ""}
                                </p>
                                <p className="mt-1 break-all font-mono text-[11px] text-gray-600">
                                  {asset.token_mint}
                                </p>
                              </div>
                              <div className="text-left sm:text-right">
                                <p className="text-sm text-gray-300">
                                  {latest
                                    ? Number(latest.token_amount).toLocaleString(
                                        undefined,
                                        { maximumFractionDigits: 6 }
                                      )
                                    : "Balance unavailable"}
                                </p>
                                <p className="mt-1 text-xs text-gray-600">
                                  {latest
                                    ? `Balance snapshot · ${new Date(
                                        latest.observed_at
                                      ).toLocaleString()}`
                                    : "No balance snapshot"}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRuleAsset(asset.id);
                                    setRuleMessage("");
                                    setRuleError("");
                                    document
                                      .getElementById("ard-protection-rule")
                                      ?.scrollIntoView({ behavior: "smooth" });
                                  }}
                                  disabled={!asset.is_active}
                                  className="mt-3 text-xs font-semibold text-red-400 transition hover:text-red-300 disabled:opacity-40"
                                >
                                  Configure liquidity alert →
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section
          id="ard-protection-rule"
          className="rounded-2xl border border-red-500/20 bg-red-950/10 p-6"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-400">
            Liquidity protection
          </p>
          <h2 className="mt-2 text-xl font-semibold">Create an alert rule</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
            Set a percentage-change threshold against the latest valid market
            liquidity snapshot. This creates an alert-only rule; it does not
            execute trades or sell tokens.
          </p>

          <form onSubmit={createRule} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-gray-300 sm:col-span-2">
              Asset
              <select
                value={ruleAsset}
                onChange={(event) => setRuleAsset(event.target.value)}
                required
                className="mt-2 w-full rounded-xl border border-white/10 bg-[#18080d] px-4 py-3 text-sm outline-none focus:border-red-500/60"
              >
                <option value="">Select a discovered asset</option>
                {assets
                  .filter((asset) => asset.is_active)
                  .map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {(asset.token_name || "Unknown token") +
                        (asset.token_symbol ? ` (${asset.token_symbol})` : "")}
                    </option>
                  ))}
              </select>
            </label>

            <label className="text-sm text-gray-300">
              Liquidity change threshold (%)
              <input
                type="number"
                min="-100"
                max="100"
                step="0.1"
                value={threshold}
                onChange={(event) => setThreshold(event.target.value)}
                required
                className="mt-2 w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 outline-none focus:border-red-500/60"
              />
              <span className="mt-1 block text-xs text-gray-500">
                Example: -20 means a 20% liquidity decrease.
              </span>
            </label>

            <label className="text-sm text-gray-300">
              Evaluation window (seconds)
              <input
                type="number"
                min="10"
                max="604800"
                value={windowSeconds}
                onChange={(event) => setWindowSeconds(event.target.value)}
                required
                className="mt-2 w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 outline-none focus:border-red-500/60"
              />
            </label>

            <label className="text-sm text-gray-300">
              Alert cooldown (seconds)
              <input
                type="number"
                min="0"
                max="2592000"
                value={cooldown}
                onChange={(event) => setCooldown(event.target.value)}
                required
                className="mt-2 w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 outline-none focus:border-red-500/60"
              />
            </label>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={savingRule || !ruleAsset}
                className="w-full rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingRule ? "Creating rule…" : "Create liquidity alert"}
              </button>
            </div>
          </form>

          {ruleMessage && (
            <p className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
              {ruleMessage}
            </p>
          )}
          {ruleError && (
            <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
              {ruleError}
            </p>
          )}
          <p className="mt-4 text-xs leading-5 text-gray-500">
            A current, non-stale liquidity market snapshot is required to create
            a rule. Notifications are queued by the backend; delivery channels
            and continuous background scheduling are not yet enabled.
          </p>
        </section>
      </div>
    </main>
  );
}
