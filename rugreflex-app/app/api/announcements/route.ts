import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createAdminClient();

    const { data, error } = await supabase
      .from("announcements")
      .select("id, title, message, type, pinned, publish_at, created_at")
      .eq("status", "published")
      .lte("publish_at", new Date().toISOString())
      .order("pinned", { ascending: false })
      .order("publish_at", { ascending: false });

    if (error) {
      console.error("Public announcements query failed:", error.message);
      return NextResponse.json(
        { error: "Unable to load announcements" },
        { status: 500 }
      );
    }

    return NextResponse.json({ announcements: data ?? [] });
  } catch {
    return NextResponse.json(
      { error: "Unable to load announcements" },
      { status: 500 }
    );
  }
}
