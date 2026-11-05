"use client";

import { useCallback, useEffect, useState } from "react";
import RugReflexNav from "@/app/components/RugReflexNav";
import AuthGateModal from "@/app/components/AuthGateModal";
import CreatorChallenges from "./CreatorChallenges";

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
  authenticated: boolean;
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

type DailyLoginStatus = {
  success: boolean;
  authenticated: boolean;
  active: boolean;
  canClaim: boolean;
  streakCount: number;
  lastClaimAt: string | null;
  nextClaimAt: string | null;
  lastReward?: {
    basePoints: number;
    bonusPoints: number;
    totalPoints: number;
  } | null;
};

export default function MiningPage() {
  const [campaign, setCampaign] = useState<CampaignStatus | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);

  const [dailyLogin, setDailyLogin] = useState<DailyLoginStatus | null>(null);
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimMessage, setClaimMessage] = useState("");
  const [countdownNow, setCountdownNow] = useState(Date.now());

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

    setAuthenticated(Boolean(data.authenticated));
    setDashboard(data);
  }, []);

  const loadDailyLogin = useCallback(async () => {
    try {
      const response = await fetch("/api/mining/daily-login", {
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to load Daily Login status.");
      }

      setDailyLogin(data);
    } catch (err) {
      console.error("Daily Login status:", err);
    }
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
      await Promise.all([loadDashboard(), loadDailyLogin()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load REFLEX Mining."
      );
    } finally {
      setLoading(false);
    }
  }, [loadDashboard, loadDailyLogin]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);


  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdownNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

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

  async function claimDailyLogin() {
    if (!authenticated) {
      setAuthOpen(true);
      return;
    }

    if (!active || !dailyLogin?.canClaim || claimLoading) return;

    setClaimLoading(true);
    setClaimMessage("");

    try {
      const response = await fetch("/api/mining/daily-login/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to claim Daily Login reward.");
      }

      setClaimMessage("Daily Login reward claimed successfully!");
      await Promise.all([loadDashboard(), loadDailyLogin()]);
    } catch (err) {
      setClaimMessage(
        err instanceof Error ? err.message : "Daily Login claim failed."
      );
      await loadDailyLogin();
    } finally {
      setClaimLoading(false);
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

  const dailyLoginRemainingMs = dailyLogin?.nextClaimAt
    ? Math.max(0, new Date(dailyLogin.nextClaimAt).getTime() - countdownNow)
    : 0;

  const dailyLoginCanClaim = Boolean(
    active &&
    dailyLogin?.authenticated &&
    (dailyLogin.canClaim || (dailyLogin.nextClaimAt && dailyLoginRemainingMs === 0))
  );

  const dailyLoginCountdown = (() => {
    const totalSeconds = Math.ceil(dailyLoginRemainingMs / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  })();


  return (
    <main className="min-h-screen bg-[#100308] text-white">
      <RugReflexNav showPromotionSubHeader={false} />

      <section className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-8 sm:pt-12">
        <div className="relative mb-10 overflow-hidden rounded-[2rem] border border-emerald-400/25 bg-[radial-gradient(ellipse_at_top_right,_rgba(16,185,129,0.18),_transparent_42%),linear-gradient(135deg,#102b22_0%,#160b16_52%,#09090d_100%)] p-7 shadow-[0_24px_80px_rgba(0,0,0,0.35)] sm:p-10 lg:p-12">
          <p className="mb-3 text-xs font-black uppercase tracking-[0.25em] text-emerald-300">
            RUGREFLEX COMMUNITY REWARDS
          </p>

          <h1 className="text-4xl font-black tracking-[-0.055em] sm:text-6xl lg:text-7xl">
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

            {!authenticated && !loading && active && (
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
              <div className="mb-10 grid gap-4 sm:grid-cols-3 lg:gap-5">
                <div className="rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-emerald-400/[0.12] to-emerald-400/[0.025] p-6 shadow-[0_12px_40px_rgba(16,185,129,0.07)] sm:p-7">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300/70">
                    Your REFLEX POINTS
                  </p>
                  <p className="mt-3 text-4xl font-black text-emerald-300">
                    {Number(dashboard.pointsBalance || 0).toLocaleString()}
                  </p>
                </div>

                <div className="rounded-3xl border border-white/[0.09] bg-gradient-to-br from-white/[0.065] to-white/[0.02] p-6 shadow-[0_12px_40px_rgba(0,0,0,0.16)] sm:p-7">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/40">
                    Available Missions
                  </p>
                  <p className="mt-3 text-4xl font-black">
                    {dashboard.missions?.length || 0}
                  </p>
                </div>

                <div className="rounded-3xl border border-white/[0.09] bg-gradient-to-br from-white/[0.065] to-white/[0.02] p-6 shadow-[0_12px_40px_rgba(0,0,0,0.16)] sm:p-7">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/40">
                    Campaign Status
                  </p>
                  <p className={`mt-3 text-2xl font-black ${active ? "text-emerald-300" : "text-amber-300"}`}>
                    {active ? "ACTIVE" : "INACTIVE"}
                  </p>
                </div>
              </div>
            )}

            <section className="relative mb-10 overflow-hidden rounded-[2rem] border border-emerald-400/25 bg-[radial-gradient(ellipse_at_top_right,_rgba(16,185,129,0.16),_transparent_45%),linear-gradient(145deg,#102b22_0%,#11151a_55%,#09090d_100%)] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.28)] sm:p-9">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.22em] text-emerald-300">
                    Daily Rewards
                  </p>
                  <h2 className="mt-2 text-2xl font-black sm:text-3xl">
                    Daily Login Bonus
                  </h2>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-white/55">
                    Check in every day to earn REFLEX POINTS and build your login streak.
                  </p>
                </div>
                <div className="rounded-3xl border border-emerald-300/30 bg-gradient-to-br from-emerald-300/20 to-emerald-500/[0.06] px-7 py-4 text-right shadow-[0_0_35px_rgba(16,185,129,0.10)]">
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-300/70">
                    Daily reward
                  </p>
                  <p className="mt-1 text-4xl font-black tracking-tight text-emerald-300">
                    +10
                  </p>
                  <p className="text-[10px] font-bold text-emerald-200/60">
                    REFLEX POINTS
                  </p>
                </div>
              </div>

              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <div className="rounded-3xl border border-white/[0.09] bg-gradient-to-br from-white/[0.07] to-black/20 p-6 shadow-inner">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/40">
                    Current login streak
                  </p>
                  <p className="mt-2 text-3xl font-black text-white">
                    {dailyLogin?.streakCount ?? 0}
                    <span className="ml-2 text-sm font-bold text-white/40">days</span>
                  </p>
                </div>

                <div className="rounded-3xl border border-white/[0.09] bg-gradient-to-br from-white/[0.07] to-black/20 p-6 shadow-inner">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/40">
                    Next reward availability
                  </p>
                  <p className="mt-2 text-4xl font-black tracking-tight text-emerald-300 tabular-nums">
                    {dailyLogin?.nextClaimAt && dailyLoginRemainingMs > 0
                      ? dailyLoginCountdown
                      : dailyLoginCanClaim
                        ? "READY"
                        : "--:--:--"}
                  </p>
                  <p className="mt-1 text-[10px] text-white/35">
                    24-hour cooldown between successful claims
                  </p>
                </div>
              </div>

              <div className="mt-6 rounded-3xl border border-emerald-400/20 bg-gradient-to-r from-emerald-400/[0.09] via-emerald-400/[0.035] to-transparent p-6">
                <p className="text-xs font-black uppercase tracking-wider text-emerald-200/70">
                  Streak milestones
                </p>
                <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-4">
                  <div>
                    <p className="text-xl font-black text-white">7 days</p>
                    <p className="mt-1 text-sm font-bold text-emerald-300">+25 bonus</p>
                  </div>
                  <div>
                    <p className="text-xl font-black text-white">14 days</p>
                    <p className="mt-1 text-sm font-bold text-emerald-300">+50 bonus</p>
                  </div>
                  <div>
                    <p className="text-xl font-black text-white">30 days</p>
                    <p className="mt-1 text-sm font-bold text-emerald-300">+100 bonus</p>
                  </div>
                </div>
              </div>

              {!authenticated ? (
                <button
                  onClick={() => setAuthOpen(true)}
                  className="mt-5 w-full rounded-2xl bg-emerald-400 px-5 py-4 text-sm font-black text-[#07140d] transition hover:bg-emerald-300"
                >
                  SIGN IN TO CLAIM DAILY POINTS
                </button>
              ) : (
                <>
                  <button
                    onClick={claimDailyLogin}
                    disabled={!active || !dailyLoginCanClaim || claimLoading || !dailyLogin}
                    className="mt-5 w-full rounded-2xl bg-emerald-400 px-5 py-4 text-sm font-black text-[#07140d] shadow-[0_8px_25px_rgba(16,185,129,0.15)] transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {claimLoading
                      ? "CLAIMING POINTS..."
                      : !active
                        ? "CAMPAIGN NOT OPEN — CLAIM LOCKED"
                        : dailyLoginCanClaim
                          ? "CLAIM DAILY POINTS (+10)"
                          : "DAILY POINTS ALREADY CLAIMED"}
                  </button>

                  {!active && (
                    <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-4 text-xs leading-5 text-amber-200/80">
                      Your daily claim button will become active when the REFLEX Mining campaign opens.
                    </p>
                  )}
                </>
              )}

              {claimMessage && (
                <p className="mt-3 text-sm leading-6 text-emerald-300">
                  {claimMessage}
                </p>
              )}

              {dailyLogin?.lastReward && (
                <p className="mt-2 text-xs text-white/40">
                  Last claim: {dailyLogin.lastReward.totalPoints} points
                  (10 base + {dailyLogin.lastReward.bonusPoints} bonus).
                </p>
              )}
            </section>

            {!active && (
              <div className="mb-10 rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-7">
                <h2 className="text-xl font-black text-amber-200">
                  Mining is not active right now
                </h2>
                <p className="mt-2 text-sm leading-6 text-white/50">
                  Published missions are visible below. Submissions and point
                  rewards will become available when the campaign opens.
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
              </>
            )}

                <CreatorChallenges
                  active={active}
                  authenticated={authenticated}
                  onSignIn={() => setAuthOpen(true)}
                />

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
                    <div className="grid gap-5 lg:grid-cols-2 xl:gap-6">
                      {dashboard.missions.map((mission) => (
                        <article
                          key={mission.id}
                          className="rounded-3xl border border-white/[0.09] bg-gradient-to-br from-white/[0.065] to-white/[0.02] p-6 shadow-[0_12px_40px_rgba(0,0,0,0.16)] sm:p-7"
                        >
                          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                            <span className="rounded-full border border-emerald-400/15 bg-emerald-400/[0.07] px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-emerald-200/75">
                              {mission.category}
                            </span>
                            <span className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] px-3 py-2 text-xs font-black tracking-wide text-emerald-300">
                              {mission.reward_points} POINTS
                            </span>
                          </div>

                          <h3 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                            {mission.title}
                          </h3>
                          <p className="mt-3 min-h-12 text-sm leading-7 text-white/60">
                            {mission.description}
                          </p>

                          <div className="mt-5 border-t border-white/[0.07] pt-4 text-xs font-medium text-white/45">
                            {mission.approval_required
                              ? "Evidence reviewed by the RugReflex team"
                              : "Completion verification required"}
                          </div>

                          {active && authenticated ? (
                            <div className="mt-5 space-y-3">
                              <select
                                value={platforms[mission.id] || "other"}
                                onChange={(event) =>
                                  setPlatforms((current) => ({
                                    ...current,
                                    [mission.id]: event.target.value,
                                  }))
                                }
                                className="w-full rounded-2xl border border-white/10 bg-[#090d0c] px-4 py-3.5 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10"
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
                                className="w-full resize-y rounded-2xl border border-white/10 bg-[#090d0c] px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10"
                              />

                              <button
                                onClick={() => submitMission(mission)}
                                disabled={submittingMission === mission.id}
                                className="w-full rounded-2xl border border-emerald-300/30 bg-gradient-to-r from-emerald-400/15 to-emerald-300/[0.06] px-4 py-4 text-xs font-black tracking-wider text-emerald-200 shadow-[0_8px_25px_rgba(16,185,129,0.07)] transition hover:border-emerald-300/50 hover:bg-emerald-400/20 disabled:opacity-50"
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
                          ) : active ? (
                            <button
                              onClick={() => setAuthOpen(true)}
                              className="mt-5 w-full rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-xs font-black text-emerald-300 transition hover:bg-emerald-400/20"
                            >
                              SIGN IN TO PARTICIPATE
                            </button>
                          ) : (
                            <div className="mt-6 rounded-2xl border border-amber-400/20 bg-gradient-to-br from-amber-400/[0.09] to-amber-400/[0.025] p-5 text-xs leading-6 text-amber-100/80 shadow-inner">
                              Mission submissions are locked while the REFLEX Mining campaign is inactive. You can complete this mission when the campaign opens.
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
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
