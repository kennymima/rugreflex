import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const TYPES = [
  "product_update",
  "new_feature",
  "maintenance",
  "important_notice",
] as const;

const STATUSES = ["draft", "published", "archived"] as const;

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const admin = await createAdminClient();
  const { data, error } = await admin
    .from("admin_users")
    .select("role, active")
    .eq("user_id", user.id)
    .eq("active", true)
    .maybeSingle();

  if (error) {
    return {
      error: NextResponse.json(
        { error: "Admin authorization failed" },
        { status: 500 }
      ),
    };
  }

  if (!data || data.role !== "admin") {
    return {
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { admin, user };
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const { data, error } = await auth.admin
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Unable to load announcements" },
      { status: 500 }
    );
  }

  return NextResponse.json({ announcements: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const type = body.type ?? "product_update";
    const status = body.status ?? "draft";
    const pinned = body.pinned === true;

    if (!title || !message || title.length > 160 || message.length > 10000) {
      return NextResponse.json(
        { error: "A title and message are required. Title must be 160 characters or fewer and message 10,000 or fewer." },
        { status: 400 }
      );
    }

    if (!TYPES.includes(type) || !STATUSES.includes(status)) {
      return NextResponse.json(
        { error: "Invalid announcement type or status" },
        { status: 400 }
      );
    }

    const publishAt = body.publish_at
      ? new Date(body.publish_at)
      : status === "published"
        ? new Date()
        : null;

    if (publishAt && Number.isNaN(publishAt.getTime())) {
      return NextResponse.json(
        { error: "Invalid publication date" },
        { status: 400 }
      );
    }

    const { data, error } = await auth.admin
      .from("announcements")
      .insert({
        title,
        message,
        type,
        status,
        pinned,
        publish_at: publishAt?.toISOString() ?? null,
        created_by: auth.user.id,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Unable to create announcement" },
        { status: 500 }
      );
    }

    return NextResponse.json({ announcement: data }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Invalid request" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";

    if (!id) {
      return NextResponse.json(
        { error: "Announcement ID is required" },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.title !== undefined) {
      if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 160) {
        return NextResponse.json({ error: "Invalid title" }, { status: 400 });
      }
      updates.title = body.title.trim();
    }

    if (body.message !== undefined) {
      if (typeof body.message !== "string" || !body.message.trim() || body.message.trim().length > 10000) {
        return NextResponse.json({ error: "Invalid message" }, { status: 400 });
      }
      updates.message = body.message.trim();
    }

    if (body.type !== undefined) {
      if (!TYPES.includes(body.type)) {
        return NextResponse.json({ error: "Invalid announcement type" }, { status: 400 });
      }
      updates.type = body.type;
    }

    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status)) {
        return NextResponse.json({ error: "Invalid announcement status" }, { status: 400 });
      }
      updates.status = body.status;

      if (body.status === "published" && body.publish_at === undefined) {
        updates.publish_at = new Date().toISOString();
      }
    }

    if (body.pinned !== undefined) {
      if (typeof body.pinned !== "boolean") {
        return NextResponse.json({ error: "Invalid pinned value" }, { status: 400 });
      }
      updates.pinned = body.pinned;
    }

    if (body.publish_at !== undefined) {
      if (body.publish_at === null || body.publish_at === "") {
        updates.publish_at = null;
      } else {
        const date = new Date(body.publish_at);
        if (Number.isNaN(date.getTime())) {
          return NextResponse.json({ error: "Invalid publication date" }, { status: 400 });
        }
        updates.publish_at = date.toISOString();
      }
    }

    const { data, error } = await auth.admin
      .from("announcements")
      .update(updates)
      .eq("id", id)
      .select()
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Unable to update announcement" },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Announcement not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ announcement: data });
  } catch {
    return NextResponse.json(
      { error: "Invalid request" },
      { status: 400 }
    );
  }
}
