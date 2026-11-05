"use client";

import { useCallback, useEffect, useState } from "react";

type Challenge = {
  id: string;
  title: string;
  slug: string;
  description: string;
  content_requirements: string | null;
  reward_points: number;
  max_submissions_per_user: number;
  platforms: string[];
  status: "draft" | "published" | "archived";
  enabled: boolean;
  starts_at: string | null;
  ends_at: string | null;
};

const PLATFORMS = [
  ["youtube", "YouTube"],
  ["tiktok", "TikTok"],
  ["facebook", "Facebook"],
  ["instagram", "Instagram"],
  ["x", "X"],
  ["other", "Other"],
];

const emptyForm = {
  title: "",
  slug: "",
  description: "",
  contentRequirements: "",
  rewardPoints: "100",
  maxSubmissionsPerUser: "1",
  platforms: ["youtube", "tiktok", "facebook", "instagram", "x"],
  status: "draft",
  enabled: true,
  startsAt: "",
  endsAt: "",
};

export default function CreatorChallengeManager() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadChallenges = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/mining/creator-challenges", {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load challenges.");
      setChallenges(result.challenges || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load challenges.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadChallenges();
  }, [loadChallenges]);

  function updateField<K extends keyof typeof emptyForm>(
    key: K,
    value: (typeof emptyForm)[K]
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function togglePlatform(platform: string) {
    setForm((current) => ({
      ...current,
      platforms: current.platforms.includes(platform)
        ? current.platforms.filter((item) => item !== platform)
        : [...current.platforms, platform],
    }));
  }

  async function createChallenge(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    const slug = form.slug.trim() ||
      form.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

    try {
      const response = await fetch("/api/admin/mining/creator-challenges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          slug,
          rewardPoints: Number(form.rewardPoints),
          maxSubmissionsPerUser: Number(form.maxSubmissionsPerUser),
          startsAt: form.startsAt || null,
          endsAt: form.endsAt || null,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create challenge.");

      setMessage("Creator challenge created successfully.");
      setForm(emptyForm);
      await loadChallenges();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create challenge.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(challenge: Challenge, status: Challenge["status"]) {
    setMessage("");
    const response = await fetch("/api/admin/mining/creator-challenges", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: challenge.id,
        title: challenge.title,
        slug: challenge.slug,
        description: challenge.description,
        contentRequirements: challenge.content_requirements || "",
        rewardPoints: challenge.reward_points,
        maxSubmissionsPerUser: challenge.max_submissions_per_user,
        platforms: challenge.platforms,
        status,
        enabled: challenge.enabled,
        startsAt: challenge.starts_at,
        endsAt: challenge.ends_at,
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      setMessage(result.error || "Could not update challenge.");
      return;
    }
    setMessage(`Challenge ${status}.`);
    await loadChallenges();
  }

  const fieldClass =
    "w-full rounded-lg border border-white/10 bg-[#1b1118] p-3 text-white placeholder:text-gray-500";

  return (
    <section className="space-y-6 rounded-2xl border border-purple-500/30 bg-[#110d16] p-5">
      <div>
        <h2 className="text-xl font-bold text-white">Creator Challenges</h2>
        <p className="mt-1 text-sm text-gray-400">
          Publish video tasks for users to complete on their own social media channels.
          Users submit their published video links for admin review.
        </p>
      </div>

      <form onSubmit={createChallenge} className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">
        <h3 className="font-semibold text-white">Create a Creator Challenge</h3>

        <input
          className={fieldClass}
          placeholder="Challenge title"
          required
          minLength={3}
          maxLength={150}
          value={form.title}
          onChange={(e) => updateField("title", e.target.value)}
        />

        <input
          className={fieldClass}
          placeholder="URL slug (optional; generated from title)"
          value={form.slug}
          onChange={(e) => updateField("slug", e.target.value)}
        />

        <textarea
          className={fieldClass}
          placeholder="Describe the video task and what creators must do."
          required
          minLength={10}
          maxLength={5000}
          rows={4}
          value={form.description}
          onChange={(e) => updateField("description", e.target.value)}
        />

        <textarea
          className={fieldClass}
          placeholder="Specific content requirements (optional)"
          maxLength={5000}
          rows={3}
          value={form.contentRequirements}
          onChange={(e) => updateField("contentRequirements", e.target.value)}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-gray-300">
            REFLEX POINTS reward
            <input
              className={`${fieldClass} mt-1`}
              type="number"
              min="1"
              step="1"
              required
              value={form.rewardPoints}
              onChange={(e) => updateField("rewardPoints", e.target.value)}
            />
          </label>
          <label className="text-sm text-gray-300">
            Maximum submissions per user
            <input
              className={`${fieldClass} mt-1`}
              type="number"
              min="1"
              max="100"
              required
              value={form.maxSubmissionsPerUser}
              onChange={(e) => updateField("maxSubmissionsPerUser", e.target.value)}
            />
          </label>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-gray-300">Accepted platforms</p>
          <div className="flex flex-wrap gap-3">
            {PLATFORMS.map(([value, label]) => (
              <label key={value} className="flex items-center gap-2 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={form.platforms.includes(value)}
                  onChange={() => togglePlatform(value)}
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-gray-300">
            Start date (optional)
            <input
              className={`${fieldClass} mt-1`}
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => updateField("startsAt", e.target.value)}
            />
          </label>
          <label className="text-sm text-gray-300">
            End date (optional)
            <input
              className={`${fieldClass} mt-1`}
              type="datetime-local"
              value={form.endsAt}
              onChange={(e) => updateField("endsAt", e.target.value)}
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-300">
          <input
            type="checkbox"
            checked={form.status === "published"}
            onChange={(e) => updateField("status", e.target.checked ? "published" : "draft")}
          />
          Publish immediately
        </label>

        {message && <p className="text-sm text-emerald-300">{message}</p>}

        <button
          type="submit"
          disabled={saving || form.platforms.length === 0}
          className="rounded-lg bg-purple-500 px-5 py-3 font-bold text-white hover:bg-purple-400 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Create Creator Challenge"}
        </button>
      </form>

      <div className="space-y-3">
        <h3 className="font-semibold text-white">Existing Creator Challenges</h3>
        {loading ? (
          <p className="text-sm text-gray-400">Loading challenges...</p>
        ) : challenges.length === 0 ? (
          <p className="text-sm text-gray-400">No Creator Challenges created yet.</p>
        ) : (
          challenges.map((challenge) => (
            <article key={challenge.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="font-semibold text-white">{challenge.title}</h4>
                  <p className="mt-1 text-sm text-gray-400">
                    {challenge.reward_points} REFLEX POINTS · Max {challenge.max_submissions_per_user} submissions per user
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    Platforms: {challenge.platforms.join(", ")}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  challenge.status === "published"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : challenge.status === "archived"
                      ? "bg-gray-500/15 text-gray-300"
                      : "bg-yellow-500/15 text-yellow-300"
                }`}>
                  {challenge.status.toUpperCase()}
                </span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-gray-300">
                {challenge.description}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {challenge.status !== "published" && (
                  <button
                    type="button"
                    onClick={() => changeStatus(challenge, "published")}
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white"
                  >
                    Publish
                  </button>
                )}
                {challenge.status !== "archived" && (
                  <button
                    type="button"
                    onClick={() => changeStatus(challenge, "archived")}
                    className="rounded-lg bg-gray-700 px-3 py-2 text-sm font-semibold text-white"
                  >
                    Archive
                  </button>
                )}
                {challenge.status !== "draft" && (
                  <button
                    type="button"
                    onClick={() => changeStatus(challenge, "draft")}
                    className="rounded-lg border border-white/20 px-3 py-2 text-sm text-gray-300"
                  >
                    Return to draft
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
