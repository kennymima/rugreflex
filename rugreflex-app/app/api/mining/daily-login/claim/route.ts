import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Please sign in to claim your daily reward." },
        { status: 401 }
      );
    }

    const { data, error } = await supabase.rpc(
      "claim_mining_daily_login",
      { p_user_id: user.id }
    );

    if (error) {
      console.error("Daily Login claim RPC error:", error);

      return NextResponse.json(
        { success: false, error: "Unable to process your daily reward." },
        { status: 500 }
      );
    }

    const result = Array.isArray(data) ? data[0] : data;

    if (!result) {
      return NextResponse.json(
        { success: false, error: "No claim result was returned." },
        { status: 500 }
      );
    }

    if (!result.claimed) {
      return NextResponse.json(
        {
          success: false,
          ...result,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        ...result,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Daily Login API error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to process your daily reward." },
      { status: 500 }
    );
  }
}
