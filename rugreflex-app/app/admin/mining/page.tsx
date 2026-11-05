"use client";

import { useEffect, useState } from "react";
import MissionManager from "./MissionManager";
import SubmissionReview from "./SubmissionReview";
import QuestionBank from "./QuestionBank";
import CreatorChallengeManager from "./CreatorChallengeManager";
import CreatorSubmissionReview from "./CreatorSubmissionReview";

type Campaign = {
  enabled: boolean;
  starts_at: string | null;
  ends_at: string | null;
  release_time_utc: string;
};

function toLocalDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 16);
}

export default function MiningAdminPage() {
  const [campaign, setCampaign] = useState<Campaign>({
    enabled: false,
    starts_at: null,
    ends_at: null,
    release_time_utc: "00:00:00",
  });
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [releaseTime, setReleaseTime] = useState("00:00");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadCampaign() {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/mining/campaign", {
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load campaign settings.");
      }

      const data: Campaign = result.campaign;
      setCampaign(data);
      setStartsAt(toLocalDateTime(data.starts_at));
      setEndsAt(toLocalDateTime(data.ends_at));
      setReleaseTime(data.release_time_utc?.slice(0, 5) || "00:00");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Loading failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCampaign();
  }, []);

  async function saveCampaign() {
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/mining/campaign", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: campaign.enabled,
          startsAt: startsAt ? new Date(startsAt).toISOString() : null,
          endsAt: endsAt ? new Date(endsAt).toISOString() : null,
          releaseTimeUtc: releaseTime,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to save settings.");
      }

      setCampaign(result.campaign);
      setMessage("Campaign settings saved successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Saving failed.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <main className="min-h-screen bg-[#10090d] p-8 text-white">Loading campaign settings...</main>;
  }

  return (
    <main className="min-h-screen bg-[#10090d] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-3xl">
        <a href="/admin" className="text-sm text-emerald-400 hover:underline">
          ← Back to Admin Dashboard
        </a>

        <h1 className="mt-6 text-3xl font-bold">REFLEX Mining</h1>
        <p className="mt-2 text-sm text-gray-400">
          Manage campaign activation, schedule and daily quiz release.
        </p>

        <section className="mt-8 space-y-6 rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold">Campaign status</h2>
              <p className="mt-1 text-sm text-gray-400">
                Enable or disable the REFLEX Mining campaign.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setCampaign((old) => ({ ...old, enabled: !old.enabled }))}
              className={`rounded-lg px-5 py-2 text-sm font-bold ${
                campaign.enabled
                  ? "bg-emerald-500 text-black"
                  : "bg-gray-700 text-white"
              }`}
            >
              {campaign.enabled ? "ON" : "OFF"}
            </button>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Campaign start (your local time)
            </label>
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(event) => setStartsAt(event.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#1b1118] p-3 text-white"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Campaign end (your local time)
            </label>
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(event) => setEndsAt(event.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#1b1118] p-3 text-white"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Daily quiz release time (UTC)
            </label>
            <input
              type="time"
              value={releaseTime}
              onChange={(event) => setReleaseTime(event.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#1b1118] p-3 text-white"
            />
            <p className="mt-1 text-xs text-gray-500">
              This is UTC time, not your local time.
            </p>
          </div>

          {message && (
            <p className="rounded-lg bg-white/5 p-3 text-sm text-emerald-300">
              {message}
            </p>
          )}

          <button
            type="button"
            onClick={saveCampaign}
            disabled={saving}
            className="w-full rounded-lg bg-emerald-500 px-5 py-3 font-bold text-black hover:bg-emerald-400 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Campaign Settings"}
          </button>
        </section>

        <QuestionBank />
        <MissionManager />
        <SubmissionReview />
        <CreatorChallengeManager />
        <CreatorSubmissionReview />
      </div>
    </main>
  );
}
