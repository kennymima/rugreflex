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
  created_at: string;
};

const labels: Record<string, string> = {
  product_update: "Product Update",
  new_feature: "New Feature",
  maintenance: "Maintenance",
  important_notice: "Important Notice",
};

export default function AnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;

    fetch("/api/announcements")
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load announcements");
        return response.json();
      })
      .then((result) => {
        if (active) setAnnouncements(result.announcements ?? []);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen flex-1 bg-[#100308] px-5 py-16 text-white sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-12">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-rose-400">
            RUGREFLEX UPDATES
          </p>
          <h1 className="text-3xl font-black sm:text-5xl">
            Announcements
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-white/50">
            Product news, new features, maintenance notices and important
            updates from the RugReflex team.
          </p>
        </div>

        <div className="mb-10">
          <Link href="/" className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-3 text-xs font-bold tracking-wider text-rose-300 transition hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-white">
            <span aria-hidden="true">←</span>
            RETURN TO HOME PAGE
          </Link>
        </div>

        {loading ? (
          <p className="py-16 text-center text-sm text-white/40">
            Loading announcements...
          </p>
        ) : error ? (
          <p className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-sm text-red-300">
            We couldn't load announcements. Please try again later.
          </p>
        ) : announcements.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-16 text-center">
            <h2 className="text-lg font-bold">No announcements yet</h2>
            <p className="mt-2 text-sm text-white/40">
              Check back here for the latest RugReflex updates.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {announcements.map((announcement) => (
              <article
                key={announcement.id}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8"
              >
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

                <h2 className="text-xl font-bold sm:text-2xl">
                  {announcement.title}
                </h2>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-white/60">
                  {announcement.message}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
