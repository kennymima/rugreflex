import { NextRequest, NextResponse } from "next/server";
import {
  createClient,
  createAdminClient,
} from "@/lib/supabase/server";
import {
  discoverArdPortfolio,
  normalizeSolanaAddress,
} from "@/lib/ard/helius-portfolio";
import { ensureArdMonitoringJobs } from "@/lib/ard/monitoring-jobs";

export const runtime = "nodejs";

async function getAuthenticatedUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  return error || !user ? null : user;
}

function fail(message: string, status = 500) {
  return NextResponse.json(
    { success: false, error: message },
    { status }
  );
}

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return fail("Authentication required", 401);

    const admin = await createAdminClient();

    const { data, error } = await admin
      .from("ard_wallets")
      .select(`
        id,address,wallet_mode,verification_status,is_active,created_at,
        ard_assets(
          id,token_mint,token_name,token_symbol,tracking_mode,is_active,
          ard_balance_snapshots(token_amount,token_decimals,observed_at,data_source)
        )
      `)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) return fail("Unable to load ARD wallets");

    return NextResponse.json({
      success: true,
      wallets: data ?? [],
    });
  } catch {
    return fail("Unable to load ARD wallets");
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return fail("Authentication required", 401);

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return fail("A valid JSON request body is required", 400);
    }

    const rawAddress =
      body && typeof body === "object" && "address" in body
        ? (body as { address?: unknown }).address
        : null;

    if (typeof rawAddress !== "string" || !rawAddress.trim()) {
      return fail("A valid Solana wallet address is required", 400);
    }

    let address: string;
    try {
      address = normalizeSolanaAddress(rawAddress);
    } catch {
      return fail("A valid Solana wallet address is required", 400);
    }

    const admin = await createAdminClient();

    const { data: existingWallet, error: lookupError } = await admin
      .from("ard_wallets")
      .select("id,address,wallet_mode,verification_status,is_active,created_at")
      .eq("user_id", user.id)
      .eq("address", address)
      .maybeSingle();

    if (lookupError) return fail("Unable to check the wallet record");

    let wallet = existingWallet;

    if (!wallet) {
      const { data: created, error: insertError } = await admin
        .from("ard_wallets")
        .insert({
          user_id: user.id,
          address,
          wallet_mode: "watch_only",
          verification_status: "watch_only",
          metadata: {
            added_via: "ard",
            ownership_verified: false,
          },
        })
        .select("id,address,wallet_mode,verification_status,is_active,created_at")
        .single();

      if (insertError || !created) {
        // Handle a concurrent request creating the same wallet.
        const { data: raced } = await admin
          .from("ard_wallets")
          .select("id,address,wallet_mode,verification_status,is_active,created_at")
          .eq("user_id", user.id)
          .eq("address", address)
          .maybeSingle();

        if (!raced) return fail("Unable to register this wallet");
        wallet = raced;
      } else {
        wallet = created;
      }
    }

    if (!wallet.is_active) {
      return fail("This wallet is inactive. Reactivate it before refreshing its portfolio.", 409);
    }

    let discovery;

    try {
      discovery = await discoverArdPortfolio(address);
    } catch {
      return NextResponse.json({
        success: true,
        wallet,
        discoveredTokenCount: 0,
        discoveryComplete: false,
        message: "Wallet registered, but portfolio discovery is temporarily unavailable. Retry later.",
      });
    }

    let assetsCreated = 0;
    let snapshotsCreated = 0;

    for (const token of discovery.tokens) {
      const { data: existingAsset, error: assetLookupError } = await admin
        .from("ard_assets")
        .select("id")
        .eq("user_id", user.id)
        .eq("wallet_id", wallet.id)
        .eq("token_mint", token.mint)
        .maybeSingle();

      if (assetLookupError) {
        return fail("Portfolio discovery could not be saved");
      }

      let assetId = existingAsset?.id;

      if (!assetId) {
        const { data: createdAsset, error: assetInsertError } = await admin
          .from("ard_assets")
          .insert({
            user_id: user.id,
            wallet_id: wallet.id,
            token_mint: token.mint,
            token_name: token.name,
            token_symbol: token.symbol,
            asset_type: "token",
            tracking_mode: "portfolio",
            discovered_at: new Date().toISOString(),
            metadata: { discovery_source: "helius_das" },
          })
          .select("id")
          .single();

        if (assetInsertError || !createdAsset) {
          const { data: racedAsset } = await admin
            .from("ard_assets")
            .select("id")
            .eq("user_id", user.id)
            .eq("wallet_id", wallet.id)
            .eq("token_mint", token.mint)
            .maybeSingle();

          if (!racedAsset) {
            return fail("Unable to save a discovered portfolio asset");
          }

          assetId = racedAsset.id;
        } else {
          assetId = createdAsset.id;
          assetsCreated++;
        }
      } else {
        const { error: updateError } = await admin
          .from("ard_assets")
          .update({
            token_name: token.name,
            token_symbol: token.symbol,
            is_active: true,
          })
          .eq("id", assetId)
          .eq("user_id", user.id);

        if (updateError) return fail("Unable to refresh a portfolio asset");
      }

      const { error: snapshotError } = await admin
        .from("ard_balance_snapshots")
        .insert({
          user_id: user.id,
          asset_id: assetId,
          token_amount: token.amount,
          token_decimals: token.decimals,
          data_source: "helius_das",
          metadata: { token_mint: token.mint },
        });

      if (snapshotError) {
        return fail("Unable to save a portfolio balance snapshot");
      }

      snapshotsCreated++;

      try {
        await ensureArdMonitoringJobs(user.id, assetId);
      } catch {
        return fail("Asset saved, but monitoring jobs could not be registered");
      }
    }

    return NextResponse.json({
      success: true,
      wallet,
      discoveredTokenCount: discovery.tokens.length,
      assetsCreated,
      snapshotsCreated,
      pagesRead: discovery.pagesRead,
      discoveryComplete: !discovery.truncated,
      ownershipVerified:
        wallet.wallet_mode === "connected" &&
        wallet.verification_status === "verified",
      limitations: [
        "Watch-only registration does not prove wallet ownership.",
        "This discovery includes fungible token balances returned by Helius DAS, not native SOL or NFTs.",
        "This request records balance snapshots but does not start a background monitoring worker.",
      ],
    });
  } catch {
    return fail("ARD wallet registration failed unexpectedly");
  }
}
