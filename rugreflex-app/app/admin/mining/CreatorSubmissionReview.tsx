"use client";

import { useCallback, useEffect, useState } from "react";

type Submission = {
  id: string;
  challenge_id: string;
  user_id: string;
  platform: string;
  content_url: string;
  content_title: string | null;
  notes: string | null;
  status: "pending" | "approved" | "rejected";
  review_reason: string | null;
  submitted_at: string;
  challenge: {
    id: string;
    title: string;
    reward_points: number;
  } | null;
};

export default function CreatorSubmissionReview() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [reason, setReason] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/admin/mining/creator-challenges/submissions?status=${filter}`,
        { cache: "no-store" }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load submissions.");
      setSubmissions(result.submissions || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load submissions.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadSubmissions();
  }, [loadSubmissions]);

  async function review(submissionId: string, decision: "approved" | "rejected") {
    const reviewReason = (reason[submissionId] || "").trim();

    if (decision === "rejected" && !reviewReason) {
      setMessage("Enter a reason before rejecting this video.");
      return;
    }

    const confirmed = window.confirm(
      decision === "approved"
        ? "Approve this creator video? REFLEX POINTS will be awarded if the campaign is active."
        : "Reject this creator video?"
    );
    if (!confirmed) return;

    setBusyId(submissionId);
    setMessage("");

    try {
      const response = await fetch(
        "/api/admin/mining/creator-challenges/submissions",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            submissionId,
            decision,
            reason: reviewReason,
          }),
        }
      );

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Review failed.");

      const awarded = Number(result.result?.pointsAwarded || 0);
      setMessage(
        decision === "approved"
          ? `Video approved. ${awarded} REFLEX POINTS awarded.`
          : "Video rejected."
      );
      await loadSubmissions();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Review failed.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-emerald-500/25 bg-[#110d16] p-5">
      <div>
        <h2 className="text-xl font-bold text-white">Creator Video Submissions</h2>
        <p className="mt-1 text-sm text-gray-400">
          Review videos published on creators&apos; external social media channels.
          Points are awarded only after a successful approval.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {["pending", "approved", "rejected", "all"].map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              filter === value
                ? "bg-emerald-500 text-black"
                : "border border-white/10 bg-white/5 text-gray-300"
            }`}
          >
            {value.charAt(0).toUpperCase() + value.slice(1)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void loadSubmissions()}
          className="rounded-lg border border-white/10 px-4 py-2 text-sm text-gray-300"
        >
          Refresh
        </button>
      </div>

      {message && (
        <p className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-emerald-300">
          {message}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-gray-400">Loading creator submissions...</p>
      ) : submissions.length === 0 ? (
        <p className="rounded-lg border border-white/10 bg-white/5 p-4 text-sm text-gray-400">
          No {filter === "all" ? "" : filter} creator submissions found.
        </p>
      ) : (
        <div className="space-y-4">
          {submissions.map((submission) => (
            <article
              key={submission.id}
              className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-white">
                    {submission.challenge?.title || "Creator Challenge"}
                  </h3>
                  <p className="mt-1 text-xs text-gray-400">
                    {submission.challenge?.reward_points ?? 0} REFLEX POINTS · {submission.platform}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  submission.status === "approved"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : submission.status === "rejected"
                      ? "bg-red-500/15 text-red-300"
                      : "bg-yellow-500/15 text-yellow-300"
                }`}>
                  {submission.status.toUpperCase()}
                </span>
              </div>

              <p className="break-all text-xs text-gray-500">
                Creator user ID: {submission.user_id}
              </p>
              <p className="text-xs text-gray-500">
                Submitted: {new Date(submission.submitted_at).toLocaleString()}
              </p>

              {submission.content_title && (
                <p className="text-sm text-gray-300">{submission.content_title}</p>
              )}

              <a
                href={submission.content_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex break-all text-sm font-semibold text-sky-400 underline"
              >
                Open submitted video
              </a>

              {submission.notes && (
                <p className="whitespace-pre-wrap text-sm text-gray-400">
                  Creator notes: {submission.notes}
                </p>
              )}

              {submission.status === "pending" ? (
                <div className="space-y-3 border-t border-white/10 pt-3">
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={reason[submission.id] || ""}
                    onChange={(event) =>
                      setReason((current) => ({
                        ...current,
                        [submission.id]: event.target.value,
                      }))
                    }
                    placeholder="Rejection reason (required only when rejecting)"
                    className="w-full rounded-lg border border-white/10 bg-[#1b1118] p-3 text-sm text-white placeholder:text-gray-500"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === submission.id}
                      onClick={() => void review(submission.id, "approved")}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                    >
                      {busyId === submission.id ? "Processing..." : "Approve video"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === submission.id}
                      onClick={() => void review(submission.id, "rejected")}
                      className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                    >
                      Reject video
                    </button>
                  </div>
                </div>
              ) : submission.review_reason ? (
                <p className="rounded-lg bg-white/5 p-3 text-sm text-gray-300">
                  Review feedback: {submission.review_reason}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
