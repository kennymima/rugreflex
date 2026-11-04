import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const admin = await createAdminClient();

    const { data, error } = await admin
      .from("mining_campaign_settings")
      .select("enabled, starts_at, ends_at")
      .eq("id", true)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        { active: false, error: "Mining status unavailable" },
        {
          status: 503,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const now = Date.now();

    const hasStarted =
      !data.starts_at || now >= new Date(data.starts_at).getTime();

    const hasNotEnded =
      !data.ends_at || now < new Date(data.ends_at).getTime();

    const active = Boolean(data.enabled && hasStarted && hasNotEnded);

    return NextResponse.json(
      {
        active,
        startsAt: data.starts_at,
        endsAt: data.ends_at,
      },
      {
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return NextResponse.json(
      { active: false, error: "Unable to check Mining status" },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
