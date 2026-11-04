"use client";

import { useEffect, useState } from "react";

type MissionInfo = {
  title: string;
  category: string;
  reward_points: number;
};

type Submission = {
  id: string;
  user_id: string;
  mission_id: string;
  completion_key: string;
  evidence_url: string;
  platform: string;
  description: string | null;
  status: "pending" | "approved" | "rejected";
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  mining_missions: MissionInfo | MissionInfo[] | null;
};

export default function SubmissionReview() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [status, setStatus] = useState("pending");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState("");
  const [message, setMessage] = useState("");

  async function loadSubmissions() {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/mining/submissions?status=${status}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load submissions.");
      }

      setSubmissions(result.submissions || []);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to load submissions."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSubmissions();
  }, [status]);

  async function reviewSubmission(
    submissionId: string,
    decision: "approved" | "rejected"
  ) {
    if (reviewing) return;

    if (
      decision === "rejected" &&
      !reason.trim()
    ) {
      setMessage("Please provide a reason before rejecting a submission.");
      return;
    }

    const confirmed = window.confirm(
      decision === "approved"
        ? "Approve this submission and award its configured REFLEX POINTS?"
        : "Reject this submission?"
    );

    if (!confirmed) return;

    setReviewing(submissionId);
    setMessage("");

    try {
      const response = await fetch("/api/admin/mining/submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId,
          decision,
          reason: reason.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Submission review failed.");
      }

      setMessage(
        decision === "approved"
          ? `Submission approved. ${result.pointsAwarded} REFLEX POINTS awarded.`
          : "Submission rejected successfully."
      );

      setReason("");
      await loadSubmissions();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Review failed."
      );
    } finally {
      setReviewing("");
    }
  }

  return (
    <section className="mt-8 space-y-5 rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
      <div>
        <h2 className="text-xl font-bold">Submission Review</h2>
        <p className="mt-1 text-sm text-gray-400">
          Review mission evidence and approve or reject user submissions.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {["pending", "approved", "rejected", "all"].map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setStatus(item)}
            className={`rounded-lg px-4 py-2 text-sm font-medium capitalize ${
              status === item
                ? "bg-emerald-500 text-black"
                : "border border-white/10 bg-white/5 text-gray-300"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {message && (
        <p className="rounded-lg bg-white/5 p-3 text-sm text-emerald-300">
          {message}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-gray-400">Loading submissions...</p>
      ) : submissions.length === 0 ? (
        <p className="rounded-lg border border-white/10 p-5 text-center text-sm text-gray-400">
          No {status === "all" ? "" : status} submissions found.
        </p>
      ) : (
        <div className="space-y-4">
          {submissions.map((submission) => {
            const mission = Array.isArray(submission.mining_missions)
              ? submission.mining_missions[0]
              : submission.mining_missions;

            return (
              <article
                key={submission.id}
                className="space-y-4 rounded-xl border border-white/10 bg-[#1b1118] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">
                      {mission?.title || "Unknown mission"}
                    </h3>
                    <p className="mt-1 text-xs text-gray-400">
                      {mission?.category || "Uncategorised"} ·{" "}
                      {mission?.reward_points ?? 0} REFLEX POINTS
                    </p>
                  </div>

                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs capitalize text-gray-300">
                    {submission.status}
                  </span>
                </div>

                <div className="space-y-1 text-sm text-gray-300">
                  <p>
                    <span className="text-gray-500">User ID:</span>{" "}
                    {submission.user_id}
                  </p>
                  <p>
                    <span className="text-gray-500">Platform:</span>{" "}
                    {submission.platform}
                  </p>
                  <p>
                    <span className="text-gray-500">Submitted:</span>{" "}
                    {new Date(submission.submitted_at).toLocaleString()}
                  </p>
                  <p>
                    <span className="text-gray-500">Completion key:</span>{" "}
                    {submission.completion_key}
                  </p>
                </div>

                {submission.description && (
                  <p className="text-sm text-gray-300">
                    {submission.description}
                  </p>
                )}

                <a
                  href={submission.evidence_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block break-all text-sm text-emerald-400 hover:underline"
                >
                  Open submitted evidence
                </a>

                {submission.status === "pending" && (
                  <div className="space-y-3 border-t border-white/10 pt-4">
                    <textarea
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      maxLength={1000}
                      rows={2}
                      placeholder="Review reason (required for rejection; optional for approval)"
                      className="w-full rounded-lg border border-white/10 bg-[#10090d] p-3 text-sm text-white"
                    />

                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={Boolean(reviewing)}
                        onClick={() =>
                          reviewSubmission(submission.id, "approved")
                        }
                        className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-bold text-black disabled:opacity-50"
                      >
                        {reviewing === submission.id
                          ? "Processing..."
                          : "Approve & Award Points"}
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(reviewing)}
                        onClick={() =>
                          reviewSubmission(submission.id, "rejected")
                        }
                        className="rounded-lg bg-red-600 px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {submission.reviewed_at && (
                  <p className="text-xs text-gray-500">
                    Reviewed: {new Date(submission.reviewed_at).toLocaleString()}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={loadSubmissions}
        disabled={loading}
        className="rounded-lg border border-white/20 px-4 py-2 text-sm text-gray-300 disabled:opacity-50"
      >
        Refresh submissions
      </button>
    </section>
  );
}
