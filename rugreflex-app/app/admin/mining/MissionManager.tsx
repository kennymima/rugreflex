"use client";

import { useEffect, useState } from "react";

type Mission = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  reward_points: number;
  enabled: boolean;
  approval_required: boolean;
  verification_mode: "automatic" | "hybrid" | "manual";
  verification_provider: "manual" | "internal" | "telegram" | "discord" | "x" | "other";
  verification_config: Record<string, unknown>;
  max_completions_per_user: number;
};

const emptyForm = {
  slug: "",
  title: "",
  description: "",
  category: "Social",
  rewardPoints: 100,
  enabled: true,
  verificationMode: "manual" as "automatic" | "hybrid" | "manual",
  verificationProvider: "manual" as "manual" | "internal" | "telegram" | "discord" | "x" | "other",
  verificationConfig: {},
  maxCompletionsPerUser: 1,
};

export default function MissionManager() {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadMissions() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/mining/missions", {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load missions.");
      }
      setMissions(result.missions || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Loading failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMissions();
  }, []);

  function updateField(name: string, value: string | number | boolean) {
    setForm((old) => ({ ...old, [name]: value }));
  }

  function editMission(mission: Mission) {
    setEditingId(mission.id);
    setForm({
      slug: mission.slug,
      title: mission.title,
      description: mission.description,
      category: mission.category,
      rewardPoints: mission.reward_points,
      enabled: mission.enabled,
      verificationMode: mission.verification_mode || "manual",
      verificationProvider: mission.verification_provider || "manual",
      verificationConfig: mission.verification_config || {},
      maxCompletionsPerUser: mission.max_completions_per_user,
    });
    setMessage("");
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function saveMission(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/mining/missions", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          ...form,
          approvalRequired: form.verificationMode !== "automatic",
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to save mission.");
      }

      setMessage(editingId ? "Mission updated successfully." : "Mission created successfully.");
      resetForm();
      await loadMissions();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Saving failed.");
    } finally {
      setSaving(false);
    }
  }

  const fieldClass =
    "w-full rounded-lg border border-white/10 bg-[#1b1118] p-3 text-white";

  return (
    <section className="mt-8 space-y-6 rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
      <div>
        <h2 className="text-xl font-bold">Mission Management</h2>
        <p className="mt-1 text-sm text-gray-400">
          Create missions and configure each mission's REFLEX POINTS reward.
        </p>
      </div>

      <form onSubmit={saveMission} className="space-y-4">
        <h3 className="font-semibold">
          {editingId ? "Edit Mission" : "Create New Mission"}
        </h3>

        <div>
          <label className="mb-1 block text-sm">Mission title</label>
          <input className={fieldClass} required maxLength={150}
            value={form.title}
            onChange={(e) => updateField("title", e.target.value)}
            placeholder="e.g. Join our Telegram community" />
        </div>

        <div>
          <label className="mb-1 block text-sm">Mission slug (unique)</label>
          <input className={fieldClass} required maxLength={80}
            value={form.slug}
            onChange={(e) => updateField("slug", e.target.value.toLowerCase())}
            placeholder="e.g. join-telegram" />
        </div>

        <div>
          <label className="mb-1 block text-sm">Description</label>
          <textarea className={fieldClass} required maxLength={2000} rows={3}
            value={form.description}
            onChange={(e) => updateField("description", e.target.value)}
            placeholder="Explain what the user must do." />
        </div>

        <div>
          <label className="mb-1 block text-sm">Category</label>
          <select className={fieldClass} value={form.category}
            onChange={(e) => updateField("category", e.target.value)}>
            <option value="Social">Social</option>
            <option value="Community">Community</option>
            <option value="Education">Education</option>
            <option value="Referral">Referral</option>
            <option value="Engagement">Engagement</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm">REFLEX POINTS reward</label>
            <input className={fieldClass} type="number" min="1" step="1" required
              value={form.rewardPoints}
              onChange={(e) => updateField("rewardPoints", Number(e.target.value))} />
          </div>

          <div>
            <label className="mb-1 block text-sm">Maximum completions per user</label>
            <input className={fieldClass} type="number" min="1" max="1000" step="1" required
              value={form.maxCompletionsPerUser}
              onChange={(e) => updateField("maxCompletionsPerUser", Number(e.target.value))} />
          </div>
        </div>

        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={form.enabled}
            onChange={(e) => updateField("enabled", e.target.checked)} />
          Mission enabled
        </label>

        <div>
          <label className="mb-1 block text-sm">Verification mode</label>
          <select className={fieldClass} value={form.verificationMode}
            onChange={(e) => updateField("verificationMode", e.target.value)}>
            <option value="manual">Manual — admin reviews submissions</option>
            <option value="hybrid">Hybrid — automated checks with manual fallback</option>
            <option value="automatic">Automatic — verified completion only</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm">Verification provider</label>
          <select className={fieldClass} value={form.verificationProvider}
            onChange={(e) => updateField("verificationProvider", e.target.value)}>
            <option value="manual">Manual review</option>
            <option value="internal">RugReflex internal verification</option>
            <option value="telegram">Telegram</option>
            <option value="discord">Discord</option>
            <option value="x">X (Twitter)</option>
            <option value="other">Other provider</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-3">
          <button disabled={saving} type="submit"
            className="rounded-lg bg-emerald-500 px-5 py-3 font-bold text-black disabled:opacity-50">
            {saving ? "Saving..." : editingId ? "Update Mission" : "Create Mission"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm}
              className="rounded-lg bg-gray-700 px-5 py-3">
              Cancel
            </button>
          )}
        </div>
      </form>

      {message && (
        <p className="rounded-lg bg-white/5 p-3 text-sm text-emerald-300">
          {message}
        </p>
      )}

      <div className="border-t border-white/10 pt-5">
        <h3 className="font-semibold">Existing Missions</h3>
        {loading ? (
          <p className="mt-3 text-sm text-gray-400">Loading missions...</p>
        ) : missions.length === 0 ? (
          <p className="mt-3 text-sm text-gray-400">No missions created yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {missions.map((mission) => (
              <div key={mission.id}
                className="rounded-lg border border-white/10 bg-black/20 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="font-semibold">{mission.title}</h4>
                    <p className="mt-1 text-xs text-gray-400">
                      {mission.category} · {mission.slug}
                    </p>
                  </div>
                  <span className={mission.enabled ? "text-emerald-400" : "text-gray-500"}>
                    {mission.enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
                <p className="mt-2 text-sm text-gray-300">{mission.description}</p>
                <p className="mt-2 text-sm text-emerald-300">
                  {mission.reward_points.toLocaleString()} REFLEX POINTS
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  Verification: {(mission.verification_mode || "manual").toUpperCase()} ·
                  {" "}Provider: {mission.verification_provider || "manual"} ·
                  {" "}Maximum {mission.max_completions_per_user} completion(s) per user
                </p>
                <button type="button" onClick={() => editMission(mission)}
                  className="mt-3 rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
                  Edit Mission
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
