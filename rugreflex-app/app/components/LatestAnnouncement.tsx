"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Announcement = {
  id: string;
  title: string;
  message: string;
  type: string;
  pinned: boolean;
  publish_at: string;
};

const labels: Record<string, string> = {
  product_update: "Product Update",
  new_feature: "New Feature",
  maintenance: "Maintenance",
  important_notice: "Important Notice",
};

export default function LatestAnnouncement() {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);

  useEffect(() => {
    let active = true;

    fetch("/api/announcements")
      .then((response) => {
        if (!response.ok) throw new Error("Failed to load");
        return response.json();
      })
      .then((result) => {
        if (active) {
          setAnnouncement(result.announcements?.[0] ?? null);
        }
      })
      .catch(() => {
        if (active) setAnnouncement(null);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!announcement) return null;

  return (
    <section className="mx-auto mt-16 max-w-6xl rounded-3xl border border-rose-500/20 bg-gradient-to-br from-[#2b0813]/80 to-[#160409]/80 p-7 sm:p-9">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-rose-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-300">
              {labels[announcement.type] ?? "Update"}
            </span>
            {announcement.pinned && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Pinned
              </span>
            )}
            <span className="text-xs text-white/30">
              {new Date(announcement.publish_at).toLocaleDateString(
                undefined,
                { year: "numeric", month: "long", day: "numeric" }
              )}
            </span>
          </div>

          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-rose-300/70">
            Latest Announcement
          </p>
          <h2 className="text-xl font-black sm:text-2xl">
            {announcement.title}
          </h2>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-white/55 line-clamp-3">
            {announcement.message}
          </p>
        </div>

        <Link
          href="/announcements"
          className="shrink-0 rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-3 text-center text-xs font-bold tracking-wider text-rose-300 transition hover:bg-rose-500/20 hover:text-white"
        >
          READ ANNOUNCEMENTS →
        </Link>
      </div>
    </section>
  );
}
