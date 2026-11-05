"use client";

import { useCallback, useEffect, useState } from "react";

type Challenge = {
  id: string;
  title: string;
  description: string;
  content_requirements: string | null;
  reward_points: number;
  platforms: string[];
  my_submissions?: {
    id: string;
    status: "pending" | "approved" | "rejected";
    review_reason: string | null;
    content_url: string;
  }[];
};

const labels: Record<string, string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  other: "Other",
};

export default function CreatorChallenges({
  active,
  authenticated,
  onSignIn,
}: {
  active: boolean;
  authenticated: boolean;
  onSignIn: () => void;
}) {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [forms, setForms] = useState<Record<string, {
    platform: string;
    contentUrl: string;
    title: string;
    notes: string;
  }>>({});
  const [submitting, setSubmitting] = useState("");
  const [messages, setMessages] = useState<Record<string, string>>({});

  const loadChallenges = useCallback(async () => {
    if (!active) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/mining/creator-challenges", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to load creator challenges.");
      }
      setChallenges(data.challenges || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load challenges.");
    } finally {
      setLoading(false);
    }
  }, [active]);

  useEffect(() => {
    void loadChallenges();
  }, [loadChallenges]);

  function update(id: string, field: string, value: string) {
    setForms((current) => ({
      ...current,
      [id]: {
        platform: current[id]?.platform || "",
        contentUrl: current[id]?.contentUrl || "",
        title: current[id]?.title || "",
        notes: current[id]?.notes || "",
        [field]: value,
      },
    }));
  }

  async function submit(challenge: Challenge) {
    const form = forms[challenge.id];
    if (!form?.platform || !form.contentUrl.trim()) {
      setMessages((current) => ({
        ...current,
        [challenge.id]: "Select a platform and paste your published video URL.",
      }));
      return;
    }

    setSubmitting(challenge.id);
    try {
      const response = await fetch("/api/mining/creator-challenges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: challenge.id,
          platform: form.platform,
          contentUrl: form.contentUrl.trim(),
          title: form.title.trim(),
          notes: form.notes.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Submission failed.");
      }
      setMessages((current) => ({
        ...current,
        [challenge.id]: "Video submitted. Awaiting admin review.",
      }));
      setForms((current) => ({
        ...current,
        [challenge.id]: { platform: "", contentUrl: "", title: "", notes: "" },
      }));
      await loadChallenges();
    } catch (err) {
      setMessages((current) => ({
        ...current,
        [challenge.id]: err instanceof Error ? err.message : "Submission failed.",
      }));
    } finally {
      setSubmitting("");
    }
  }

  return (
    <section className="mb-10">
      <div className="mb-5">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-300">
          VIDEO CREATOR PROGRAM
        </p>
        <h2 className="mt-2 text-2xl font-black sm:text-3xl">Creator Challenges</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">
          Create videos on your own social channels, publish them, and submit
          the video links here. Admins review submissions before REFLEX POINTS
          are awarded.
        </p>
      </div>

      {!active ? (
        <div className="rounded-3xl border border-amber-400/20 bg-amber-400/[0.05] p-6">
          <p className="font-bold text-amber-200">Creator Challenges are currently locked</p>
          <p className="mt-2 text-sm leading-6 text-white/50">
            The REFLEX Mining campaign is inactive. Challenges and submissions
            will become available when the campaign opens.
          </p>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-white/10 p-6 text-sm text-white/50">
          Loading creator challenges...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-400/20 p-5 text-sm text-red-200">
          {error}
        </div>
      ) : challenges.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-sm text-white/50">
          No creator challenges have been published yet.
        </div>
      ) : (
        <div className="grid gap-5">
          {challenges.map((challenge) => (
            <article key={challenge.id} className="rounded-3xl border border-emerald-400/20 bg-gradient-to-br from-emerald-400/[0.07] to-white/[0.02] p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1">
                  <h3 className="text-lg font-black">{challenge.title}</h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/65">
                    {challenge.description}
                  </p>
                </div>
                <span className="rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-3 py-2 text-sm font-black text-emerald-200">
                  +{challenge.reward_points.toLocaleString()} POINTS
                </span>
              </div>

              {challenge.content_requirements && (
                <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                    Video requirements
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/65">
                    {challenge.content_requirements}
                  </p>
                </div>
              )}

              <p className="mt-4 text-xs text-white/40">
                Accepted platforms: {challenge.platforms.map((p) => labels[p] || p).join(", ")}
              </p>

              {(challenge.my_submissions || []).map((submission) => (
                <div key={submission.id} className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3 text-xs">
                  <p className="font-bold">
                    Submission status: <span className={
                      submission.status === "approved" ? "text-emerald-300" :
                      submission.status === "rejected" ? "text-red-300" : "text-amber-300"
                    }>{submission.status.toUpperCase()}</span>
                  </p>
                  <a href={submission.content_url} target="_blank" rel="noreferrer" className="mt-2 block break-all text-emerald-300 underline">
                    {submission.content_url}
                  </a>
                  {submission.review_reason && (
                    <p className="mt-2 text-red-200">Admin feedback: {submission.review_reason}</p>
                  )}
                </div>
              ))}

              {authenticated ? (
                <div className="mt-5 grid gap-3">
                  <p className="text-xs font-black uppercase tracking-widest text-white/60">
                    Submit your published video
                  </p>
                  <select
                    value={forms[challenge.id]?.platform || ""}
                    onChange={(e) => update(challenge.id, "platform", e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#090d0c] px-4 py-3 text-sm text-white"
                  >
                    <option value="">Select social platform</option>
                    {challenge.platforms.map((p) => (
                      <option key={p} value={p}>{labels[p] || p}</option>
                    ))}
                  </select>
                  <input
                    type="url"
                    value={forms[challenge.id]?.contentUrl || ""}
                    onChange={(e) => update(challenge.id, "contentUrl", e.target.value)}
                    placeholder="Paste your published video URL"
                    className="w-full rounded-xl border border-white/10 bg-[#090d0c] px-4 py-3 text-sm text-white placeholder:text-white/30"
                  />
                  <input
                    value={forms[challenge.id]?.title || ""}
                    onChange={(e) => update(challenge.id, "title", e.target.value)}
                    placeholder="Video title (optional)"
                    className="w-full rounded-xl border border-white/10 bg-[#090d0c] px-4 py-3 text-sm text-white placeholder:text-white/30"
                  />
                  <textarea
                    value={forms[challenge.id]?.notes || ""}
                    onChange={(e) => update(challenge.id, "notes", e.target.value)}
                    placeholder="Notes for the reviewer (optional)"
                    rows={2}
                    className="w-full rounded-xl border border-white/10 bg-[#090d0c] px-4 py-3 text-sm text-white placeholder:text-white/30"
                  />
                  <button
                    onClick={() => submit(challenge)}
                    disabled={submitting === challenge.id}
                    className="w-full rounded-xl bg-emerald-400 px-4 py-3.5 text-xs font-black tracking-wider text-black disabled:opacity-50"
                  >
                    {submitting === challenge.id ? "SUBMITTING..." : "SUBMIT VIDEO FOR REVIEW"}
                  </button>
                  {messages[challenge.id] && (
                    <p className="text-xs leading-5 text-emerald-200">{messages[challenge.id]}</p>
                  )}
                </div>
              ) : (
                <button onClick={onSignIn} className="mt-5 w-full rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-xs font-black text-emerald-300">
                  SIGN IN TO SUBMIT YOUR VIDEO
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
