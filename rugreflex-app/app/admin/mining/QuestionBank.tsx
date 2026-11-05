"use client";

import { useEffect, useState } from "react";

type Question = {
  id: string;
  publish_on: string;
  question: string;
  options: string[];
  correct_option: number;
  explanation: string;
  reward_points: number;
  status: "draft" | "scheduled" | "archived";
  created_at?: string;
};

const emptyForm = {
  publishOn: "",
  question: "",
  options: "",
  correctOption: 0,
  explanation: "",
  rewardPoints: 100,
  status: "draft" as "draft" | "scheduled" | "archived",
};

const inputClass =
  "w-full rounded-lg border border-white/10 bg-[#1b1118] p-3 text-white";

export default function QuestionBank() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [bulkText, setBulkText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [showBulk, setShowBulk] = useState(false);

  const options = form.options
    .split("\n")
    .map((option) => option.trim())
    .filter(Boolean);

  async function loadQuestions() {
    setLoading(true);

    try {
      const response = await fetch("/api/admin/mining/questions", {
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load questions.");
      }

      setQuestions(result.questions || []);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Loading questions failed."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQuestions();
  }, []);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  function editQuestion(question: Question) {
    setEditingId(question.id);
    setForm({
      publishOn: question.publish_on,
      question: question.question,
      options: question.options.join("\n"),
      correctOption: question.correct_option,
      explanation: question.explanation || "",
      rewardPoints: question.reward_points,
      status: question.status,
    });

    setMessage("");
  }

  async function saveQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const payload = {
        publishOn: form.publishOn,
        question: form.question,
        options,
        correctOption: Number(form.correctOption),
        explanation: form.explanation,
        rewardPoints: Number(form.rewardPoints),
        status: form.status,
      };

      const response = await fetch("/api/admin/mining/questions", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingId ? { ...payload, id: editingId } : payload
        ),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to save question.");
      }

      setMessage(editingId ? "Question updated successfully." : "Question created successfully.");
      resetForm();
      await loadQuestions();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Saving failed.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadBulk(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const parsed = JSON.parse(bulkText);

      if (!Array.isArray(parsed)) {
        throw new Error("Bulk upload must be a JSON array of questions.");
      }

      const response = await fetch("/api/admin/mining/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questions: parsed }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Bulk upload failed.");
      }

      setMessage(`${result.count} questions uploaded successfully.`);
      setBulkText("");
      setShowBulk(false);
      await loadQuestions();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Bulk upload failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-8 space-y-6 rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Daily Question Bank</h2>
          <p className="mt-1 text-sm text-gray-400">
            Create, schedule and manage daily REFLEX Mining quiz questions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowBulk(!showBulk);
            setMessage("");
          }}
          className="rounded-lg border border-emerald-500/40 px-4 py-2 text-sm text-emerald-300 hover:bg-emerald-500/10"
        >
          {showBulk ? "Close Bulk Upload" : "Bulk Upload"}
        </button>
      </div>

      {message && (
        <p className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-emerald-300">
          {message}
        </p>
      )}

      {showBulk && (
        <form onSubmit={uploadBulk} className="space-y-4 rounded-lg border border-white/10 p-4">
          <h3 className="font-semibold">Bulk Question Upload</h3>
          <p className="text-xs text-gray-400">
            Paste a JSON array containing 1–100 questions. Each question needs
            publishOn, question, options, correctOption, explanation,
            rewardPoints and status. Dates must be unique.
          </p>

          <textarea
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            rows={12}
            required
            placeholder={`[
  {
    "publishOn": "2026-11-05",
    "question": "What does SOL represent?",
    "options": ["Solana", "Bitcoin", "Ethereum"],
    "correctOption": 0,
    "explanation": "SOL is the native token of Solana.",
    "rewardPoints": 100,
    "status": "scheduled"
  }
]`}
            className={`${inputClass} font-mono text-xs`}
          />

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-500 px-5 py-3 font-bold text-black disabled:opacity-50"
          >
            {saving ? "Uploading..." : "Upload Questions"}
          </button>
        </form>
      )}

      <form onSubmit={saveQuestion} className="space-y-4 rounded-lg border border-white/10 p-4">
        <h3 className="font-semibold">
          {editingId ? "Edit Question" : "Create New Question"}
        </h3>

        <div>
          <label className="mb-2 block text-sm">Publication date (UTC)</label>
          <input
            type="date"
            required
            value={form.publishOn}
            onChange={(e) => setForm({ ...form, publishOn: e.target.value })}
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm">Question</label>
          <textarea
            required
            maxLength={1000}
            rows={3}
            value={form.question}
            onChange={(e) => setForm({ ...form, question: e.target.value })}
            placeholder="Enter the daily quiz question"
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm">Answer options (one per line, 2–6)</label>
          <textarea
            required
            rows={5}
            value={form.options}
            onChange={(e) => setForm({ ...form, options: e.target.value })}
            placeholder={"Option A\nOption B\nOption C\nOption D"}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-500">
            Current options: {options.length}
          </p>
        </div>

        <div>
          <label className="mb-2 block text-sm">Correct answer</label>
          <select
            value={form.correctOption}
            onChange={(e) =>
              setForm({ ...form, correctOption: Number(e.target.value) })
            }
            disabled={options.length < 1}
            className={inputClass}
          >
            {options.map((option, index) => (
              <option key={index} value={index}>
                {String.fromCharCode(65 + index)} — {option}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm">Answer explanation</label>
          <textarea
            rows={3}
            maxLength={2000}
            value={form.explanation}
            onChange={(e) => setForm({ ...form, explanation: e.target.value })}
            placeholder="Explain why the answer is correct"
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm">REFLEX POINTS reward</label>
          <input
            type="number"
            min="1"
            step="1"
            required
            value={form.rewardPoints}
            onChange={(e) =>
              setForm({ ...form, rewardPoints: Number(e.target.value) })
            }
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm">Question status</label>
          <select
            value={form.status}
            onChange={(e) =>
              setForm({
                ...form,
                status: e.target.value as Question["status"],
              })
            }
            className={inputClass}
          >
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving || options.length < 2 || options.length > 6}
            className="rounded-lg bg-emerald-500 px-5 py-3 font-bold text-black disabled:opacity-50"
          >
            {saving ? "Saving..." : editingId ? "Update Question" : "Save Question"}
          </button>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-white/20 px-5 py-3"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="font-semibold">Existing Questions ({questions.length})</h3>
          <button
            type="button"
            onClick={loadQuestions}
            disabled={loading}
            className="text-sm text-emerald-400 hover:underline"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-gray-400">Loading questions...</p>
        ) : questions.length === 0 ? (
          <p className="rounded-lg border border-white/10 p-4 text-sm text-gray-400">
            No daily questions created yet.
          </p>
        ) : (
          <div className="space-y-3">
            {questions.map((question) => (
              <div
                key={question.id}
                className="rounded-lg border border-white/10 bg-black/20 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-gray-400">
                    {question.publish_on} (UTC)
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      question.status === "scheduled"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : question.status === "archived"
                        ? "bg-gray-500/20 text-gray-300"
                        : "bg-yellow-500/15 text-yellow-300"
                    }`}
                  >
                    {question.status.toUpperCase()}
                  </span>
                </div>

                <p className="mt-3 font-medium">{question.question}</p>
                <p className="mt-2 text-xs text-gray-400">
                  {question.options.length} options · Correct:{" "}
                  {String.fromCharCode(65 + question.correct_option)} ·{" "}
                  {question.reward_points} REFLEX POINTS
                </p>

                <button
                  type="button"
                  onClick={() => editQuestion(question)}
                  className="mt-3 text-sm text-emerald-400 hover:underline"
                >
                  Edit Question
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
