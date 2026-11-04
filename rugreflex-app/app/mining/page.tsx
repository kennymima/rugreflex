"use client";

import { useCallback, useEffect, useState } from "react";
import RugReflexNav from "@/app/components/RugReflexNav";
import AuthGateModal from "@/app/components/AuthGateModal";

type Mission = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  reward_points: number;
  approval_required: boolean;
  max_completions_per_user: number;
  completedCount: number;
  pendingCount: number;
};

type DailyQuestion = {
  id: string;
  question: string;
  options: unknown[];
  publishOn: string;
  rewardPoints: number;
  answered: boolean;
  pointsAwarded: number;
};

type Dashboard = {
  success: boolean;
  active: boolean;
  pointsBalance: number;
  missions: Mission[];
  dailyQuestion: DailyQuestion | null;
};

type CampaignStatus = {
  active: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
};

export default function MiningPage() {
  const [campaign, setCampaign] = useState<CampaignStatus | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);

  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [platforms, setPlatforms] = useState<Record<string, string>>({});
  const [descriptions, setDescriptions] = useState<Record<string, string>>({});
  const [submittingMission, setSubmittingMission] = useState<string | null>(null);
  const [missionMessages, setMissionMessages] = useState<Record<string, string>>({});

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answerLoading, setAnswerLoading] = useState(false);
  const [answerResult, setAnswerResult] = useState<{
    correct: boolean;
    pointsAwarded: number;
    explanation: string | null;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    const response = await fetch("/api/mining/dashboard", {
      cache: "no-store",
    });

    if (response.status === 401) {
      setAuthenticated(false);
      setDashboard(null);
      return;
    }

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error || "Unable to load Mining dashboard.");
    }

    setAuthenticated(true);
    setDashboard(data);
  }, []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const statusResponse = await fetch("/api/mining/status", {
        cache: "no-store",
      });

      const statusData = await statusResponse.json();

      if (!statusResponse.ok) {
        throw new Error(statusData.error || "Unable to load campaign status.");
      }

      setCampaign(statusData);
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load REFLEX Mining."
      );
    } finally {
      setLoading(false);
    }
  }, [loadDashboard]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  async function submitMission(mission: Mission) {
    if (!authenticated) {
      setAuthOpen(true);
      return;
    }

    const evidenceUrl = (evidence[mission.id] || "").trim();

    if (!evidenceUrl) {
      setMissionMessages((current) => ({
        ...current,
        [mission.id]: "Enter your evidence URL before submitting.",
      }));
      return;
    }

    setSubmittingMission(mission.id);
    setMissionMessages((current) => ({
      ...current,
      [mission.id]: "",
    }));

    try {
      const response = await fetch("/api/mining/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          missionId: mission.id,
          completionKey: `${mission.slug}-${Date.now()}`,
          evidenceUrl,
          platform: platforms[mission.id] || "other",
          description: descriptions[mission.id] || "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to submit mission.");
      }

      setMissionMessages((current) => ({
        ...current,
        [mission.id]: data.message || "Mission submitted for review.",
      }));

      setEvidence((current) => ({ ...current, [mission.id]: "" }));
      setDescriptions((current) => ({ ...current, [mission.id]: "" }));

      await loadDashboard();
    } catch (err) {
      setMissionMessages((current) => ({
        ...current,
        [mission.id]:
          err instanceof Error ? err.message : "Mission submission failed.",
      }));
    } finally {
      setSubmittingMission(null);
    }
  }

  async function submitAnswer() {
    if (!authenticated) {
      setAuthOpen(true);
      return;
    }

    if (!dashboard?.dailyQuestion || selectedOption === null) return;

    setAnswerLoading(true);
    setError("");
    setAnswerResult(null);

    try {
      const response = await fetch("/api/mining/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: dashboard.dailyQuestion.id,
          selectedOption,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to submit your answer.");
      }

      setAnswerResult({
        correct: Boolean(data.correct),
        pointsAwarded: Number(data.pointsAwarded || 0),
        explanation: data.explanation || null,
      });

      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to submit your answer."
      );
    } finally {
      setAnswerLoading(false);
    }
  }

  const active = Boolean(campaign?.active);
  const question = dashboard?.dailyQuestion;

  return (
    <main className="min-h-screen bg-[#100308] text-white">
      <RugReflexNav showPromotionSubHeader={false} />

      <section className="mx-auto max-w-6xl px-5 pb-20 pt-12 sm:px-8">
        <div className="mb-10 overflow-hidden rounded-3xl border border-emerald-400/20 bg-gradient-to-br from-emerald-950/50 via-[#1b0710] to-[#100308] p-7 sm:p-10">
          <p className="mb-3 text-xs font-black uppercase tracking-[0.25em] text-emerald-300">
            RUGREFLEX COMMUNITY REWARDS
          </p>

          <h1 className="text-4xl font-black tracking-tight sm:text-6xl">
            REFLEX <span className="text-emerald-300">MINING</span>
          </h1>

          <p className="mt-5 max-w-2xl text-sm leading-7 text-white/60 sm:text-base">
            Learn, participate, complete community missions and earn REFLEX
            POINTS. Every contribution helps grow the RugReflex ecosystem.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <span className={`rounded-full px-4 py-2 text-xs font-black ${
              active
                ? "border border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                : "border border-amber-400/20 bg-amber-400/10 text-amber-300"
            }`}>
              {loading ? "CHECKING CAMPAIGN..." : active ? "CAMPAIGN ACTIVE" : "CAMPAIGN INACTIVE"}
            </span>

            {!authenticated && !loading && (
              <button
                onClick={() => setAuthOpen(true)}
                className="rounded-xl bg-emerald-400 px-5 py-3 text-xs font-black text-[#07140d] transition hover:bg-emerald-300"
              >
                JOIN REFLEX MINING
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-2xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-20 text-center text-sm text-white/40">
            Loading REFLEX Mining...
          </div>
        ) : (
          <>
            {authenticated && dashboard && (
              <div className="mb-10 grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-6">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300/70">
                    Your REFLEX POINTS
                  </p>
                  <p className="mt-3 text-4xl font-black text-emerald-300">
                    {Number(dashboard.pointsBalance || 0).toLocaleString()}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/40">
                    Available Missions
                  </p>
                  <p className="mt-3 text-4xl font-black">
                    {dashboard.missions?.length || 0}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/40">
                    Campaign Status
                  </p>
                  <p className={`mt-3 text-2xl font-black ${active ? "text-emerald-300" : "text-amber-300"}`}>
                    {active ? "ACTIVE" : "INACTIVE"}
                  </p>
                </div>
              </div>
            )}

            {!active && (
              <div className="mb-10 rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-7">
                <h2 className="text-xl font-black text-amber-200">
                  Mining is not active right now
                </h2>
                <p className="mt-2 text-sm leading-6 text-white/50">
                  The next REFLEX Mining campaign and its missions will appear
                  here when the campaign opens.
                </p>
              </div>
            )}

            {active && (
              <>
                <section className="mb-12">
                  <div className="mb-5">
                    <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-300">
                      DAILY LEARNING
                    </p>
                    <h2 className="mt-2 text-2xl font-black sm:text-3xl">
                      Daily Mining Quiz
                    </h2>
                    <p className="mt-2 text-sm text-white/45">
                      Answer the daily question correctly to earn its configured points.
                    </p>
                  </div>

                  {!question ? (
                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-7 text-sm text-white/45">
                      Today's question is not available yet. Please check back later.
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-emerald-400/20 bg-[#170811] p-6 sm:p-8">
                      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                          Today's Question
                        </span>
                        <span className="text-xs font-bold text-emerald-300">
                          {question.rewardPoints} POINTS
                        </span>
                      </div>

                      <h3 className="text-lg font-bold leading-7 sm:text-xl">
                        {question.question}
                      </h3>

                      <div className="mt-6 space-y-3">
                        {question.options.map((option, index) => (
                          <button
                            key={index}
                            disabled={question.answered || answerLoading}
                            onClick={() => setSelectedOption(index)}
                            className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left text-sm transition ${
                              selectedOption === index
                                ? "border-emerald-400 bg-emerald-400/10 text-white"
                                : "border-white/10 bg-white/[0.03] text-white/70 hover:border-emerald-400/40"
                            } disabled:cursor-not-allowed disabled:opacity-70`}
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 text-xs font-black">
                              {String.fromCharCode(65 + index)}
                            </span>
                            <span>{String(option)}</span>
                          </button>
                        ))}
                      </div>

                      {question.answered ? (
                        <div className="mt-6 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-4 text-sm text-emerald-200">
                          You have already answered today's question.
                          {question.pointsAwarded > 0 &&
                            ` You earned ${question.pointsAwarded} points.`}
                        </div>
                      ) : (
                        <button
                          onClick={submitAnswer}
                          disabled={selectedOption === null || answerLoading || !authenticated}
                          className="mt-6 w-full rounded-xl bg-emerald-400 px-5 py-4 text-sm font-black text-[#07140d] transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {!authenticated
                            ? "SIGN IN TO ANSWER"
                            : answerLoading
                              ? "SUBMITTING ANSWER..."
                              : "SUBMIT ANSWER"}
                        </button>
                      )}

                      {answerResult && (
                        <div className={`mt-5 rounded-xl border p-4 text-sm ${
                          answerResult.correct
                            ? "border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-200"
                            : "border-amber-400/20 bg-amber-400/[0.06] text-amber-200"
                        }`}>
                          <p className="font-black">
                            {answerResult.correct
                              ? `Correct! You earned ${answerResult.pointsAwarded} points.`
                              : "Not quite. Better luck on the next question."}
                          </p>
                          {answerResult.explanation && (
                            <p className="mt-2 leading-6 text-white/60">
                              {answerResult.explanation}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                <section>
                  <div className="mb-5">
                    <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-300">
                      COMMUNITY PARTICIPATION
                    </p>
                    <h2 className="mt-2 text-2xl font-black sm:text-3xl">
                      Mining Missions
                    </h2>
                    <p className="mt-2 text-sm text-white/45">
                      Complete available tasks and submit evidence for verification.
                    </p>
                  </div>

                  {!dashboard?.missions?.length ? (
                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
                      <h3 className="font-bold">No missions available yet</h3>
                      <p className="mt-2 text-sm text-white/40">
                        New community missions will appear here when published.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-5 md:grid-cols-2">
                      {dashboard.missions.map((mission) => (
                        <article
                          key={mission.id}
                          className="rounded-2xl border border-white/10 bg-white/[0.03] p-6"
                        >
                          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                            <span className="rounded-full bg-white/[0.06] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/50">
                              {mission.category}
                            </span>
                            <span className="text-sm font-black text-emerald-300">
                              {mission.reward_points} POINTS
                            </span>
                          </div>

                          <h3 className="text-lg font-black">
                            {mission.title}
                          </h3>
                          <p className="mt-3 min-h-12 text-sm leading-6 text-white/50">
                            {mission.description}
                          </p>

                          <div className="mt-4 text-xs text-white/35">
                            {mission.approval_required
                              ? "Evidence reviewed by the RugReflex team"
                              : "Completion verification required"}
                          </div>

                          {authenticated ? (
                            <div className="mt-5 space-y-3">
                              <select
                                value={platforms[mission.id] || "other"}
                                onChange={(event) =>
                                  setPlatforms((current) => ({
                                    ...current,
                                    [mission.id]: event.target.value,
                                  }))
                                }
                                className="w-full rounded-xl border border-white/10 bg-[#100308] px-4 py-3 text-sm text-white outline-none focus:border-emerald-400/50"
                              >
                                <option value="other">Other platform</option>
                                <option value="x">X / Twitter</option>
                                <option value="telegram">Telegram</option>
                                <option value="discord">Discord</option>
                                <option value="reddit">Reddit</option>
                                <option value="youtube">YouTube</option>
                                <option value="tiktok">TikTok</option>
                                <option value="instagram">Instagram</option>
                              </select>

                              <input
                                type="url"
                                value={evidence[mission.id] || ""}
                                onChange={(event) =>
                                  setEvidence((current) => ({
                                    ...current,
                                    [mission.id]: event.target.value,
                                  }))
                                }
                                placeholder="Paste your evidence URL"
                                className="w-full rounded-xl border border-white/10 bg-[#100308] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-emerald-400/50"
                              />

                              <textarea
                                value={descriptions[mission.id] || ""}
                                onChange={(event) =>
                                  setDescriptions((current) => ({
                                    ...current,
                                    [mission.id]: event.target.value,
                                  }))
                                }
                                placeholder="Additional details (optional)"
                                rows={2}
                                className="w-full resize-y rounded-xl border border-white/10 bg-[#100308] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-emerald-400/50"
                              />

                              <button
                                onClick={() => submitMission(mission)}
                                disabled={submittingMission === mission.id}
                                className="w-full rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-xs font-black text-emerald-300 transition hover:bg-emerald-400/20 disabled:opacity-50"
                              >
                                {submittingMission === mission.id
                                  ? "SUBMITTING..."
                                  : "SUBMIT MISSION"}
                              </button>

                              {missionMessages[mission.id] && (
                                <p className="text-xs leading-5 text-emerald-300">
                                  {missionMessages[mission.id]}
                                </p>
                              )}
                            </div>
                          ) : (
                            <button
                              onClick={() => setAuthOpen(true)}
                              className="mt-5 w-full rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-xs font-black text-emerald-300 transition hover:bg-emerald-400/20"
                            >
                              SIGN IN TO PARTICIPATE
                            </button>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </section>

      <AuthGateModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        feature="REFLEX Mining"
      />
    </main>
  );
}
