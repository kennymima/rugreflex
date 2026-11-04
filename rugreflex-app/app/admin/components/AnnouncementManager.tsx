"use client";

import { useEffect, useState } from "react";

type Announcement = {
  id: string;
  title: string;
  message: string;
  type: string;
  status: string;
  pinned: boolean;
  publish_at: string | null;
  created_at: string;
};

const types = [
  { value: "product_update", label: "Product Update" },
  { value: "new_feature", label: "New Feature" },
  { value: "maintenance", label: "Maintenance" },
  { value: "important_notice", label: "Important Notice" },
];

export default function AnnouncementManager() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [type, setType] = useState("product_update");
  const [status, setStatus] = useState("draft");
  const [publishAt, setPublishAt] = useState("");
  const [pinned, setPinned] = useState(false);

  async function loadAnnouncements() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/announcements");
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load announcements");
      }

      setItems(result.announcements ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load announcements");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAnnouncements();
  }, []);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setMessage("");
    setType("product_update");
    setStatus("draft");
    setPublishAt("");
    setPinned(false);
  }

  function editAnnouncement(item: Announcement) {
    setEditingId(item.id);
    setTitle(item.title);
    setMessage(item.message);
    setType(item.type);
    setStatus(item.status);
    setPublishAt(
      item.publish_at
        ? new Date(item.publish_at).toISOString().slice(0, 16)
        : ""
    );
    setPinned(item.pinned);
    setNotice("");
    setError("");
  }

  async function saveAnnouncement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    if (!title.trim() || !message.trim()) {
      setError("Please enter both a title and announcement message.");
      setSaving(false);
      return;
    }

    try {
      const payload = {
        title: title.trim(),
        message: message.trim(),
        type,
        status,
        pinned,
        publish_at: publishAt
          ? new Date(publishAt).toISOString()
          : status === "published"
            ? new Date().toISOString()
            : null,
      };

      const response = await fetch("/api/admin/announcements", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingId ? { id: editingId, ...payload } : payload
        ),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save announcement");
      }

      setNotice(editingId ? "Announcement updated." : "Announcement created.");
      resetForm();
      await loadAnnouncements();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save announcement");
    } finally {
      setSaving(false);
    }
  }

  async function updateAnnouncement(
    id: string,
    changes: Partial<Announcement>
  ) {
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...changes }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update announcement");
      }

      setNotice("Announcement updated.");
      await loadAnnouncements();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update announcement");
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-zinc-800 bg-zinc-950 p-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-white">
          Announcement Management
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Create and manage updates displayed on the public announcements page.
        </p>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {notice && (
        <p className="mb-4 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {notice}
        </p>
      )}

      <form
        onSubmit={saveAnnouncement}
        className="space-y-4 rounded-xl border border-zinc-800 bg-black/20 p-4"
      >
        <h3 className="font-medium text-white">
          {editingId ? "Edit Announcement" : "Create Announcement"}
        </h3>

        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Announcement title"
          maxLength={160}
          required
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-white outline-none focus:border-rose-500"
        />

        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Write your announcement..."
          rows={5}
          maxLength={10000}
          required
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-white outline-none focus:border-rose-500"
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs text-zinc-400">
            Announcement type
            <select
              value={type}
              onChange={(event) => setType(event.target.value)}
              className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-3 text-sm text-white"
            >
              {types.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-zinc-400">
            Publication status
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-3 text-sm text-white"
            >
              <option value="draft">Save as Draft</option>
              <option value="published">Publish / Schedule</option>
              <option value="archived">Archive</option>
            </select>
          </label>
        </div>

        <label className="block text-xs text-zinc-400">
          Publication date and time (optional)
          <input
            type="datetime-local"
            value={publishAt}
            onChange={(event) => setPublishAt(event.target.value)}
            className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-3 text-sm text-white"
          />
          <span className="mt-1 block text-zinc-500">
            Leave empty to publish immediately when status is Published.
          </span>
        </label>

        <label className="flex items-center gap-3 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={pinned}
            onChange={(event) => setPinned(event.target.checked)}
            className="h-4 w-4 accent-rose-500"
          />
          Pin this announcement
        </label>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : editingId
                ? "Save Changes"
                : "Create Announcement"}
          </button>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-zinc-700 px-5 py-3 text-sm text-zinc-300 hover:bg-zinc-800"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      <div className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-white">Existing Announcements</h3>
          <button
            type="button"
            onClick={() => void loadAnnouncements()}
            className="text-xs text-rose-400 hover:text-rose-300"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="py-8 text-sm text-zinc-500">
            Loading announcements...
          </p>
        ) : items.length === 0 ? (
          <p className="rounded-xl border border-zinc-800 p-6 text-center text-sm text-zinc-500">
            No announcements created yet.
          </p>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-zinc-800 bg-black/20 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h4 className="font-medium text-white">{item.title}</h4>
                    <p className="mt-1 text-xs text-zinc-500">
                      {types.find((entry) => entry.value === item.type)?.label ?? item.type}
                      {" · "}
                      {item.status}
                      {item.pinned ? " · Pinned" : ""}
                    </p>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-zinc-400">
                      {item.message}
                    </p>
                    {item.publish_at && (
                      <p className="mt-2 text-xs text-zinc-600">
                        Publication date: {new Date(item.publish_at).toLocaleString()}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => editAnnouncement(item)}
                      className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void updateAnnouncement(item.id, {
                          pinned: !item.pinned,
                        })
                      }
                      className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
                    >
                      {item.pinned ? "Unpin" : "Pin"}
                    </button>

                    {item.status !== "published" ? (
                      <button
                        type="button"
                        onClick={() =>
                          void updateAnnouncement(item.id, {
                            status: "published",
                            publish_at: new Date().toISOString(),
                          })
                        }
                        className="rounded-lg border border-emerald-700/50 px-3 py-2 text-xs text-emerald-300 hover:bg-emerald-500/10"
                      >
                        Publish Now
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          void updateAnnouncement(item.id, { status: "draft" })
                        }
                        className="rounded-lg border border-amber-700/50 px-3 py-2 text-xs text-amber-300 hover:bg-amber-500/10"
                      >
                        Unpublish
                      </button>
                    )}

                    {item.status !== "archived" && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateAnnouncement(item.id, { status: "archived" })
                        }
                        className="rounded-lg border border-red-900/60 px-3 py-2 text-xs text-red-300 hover:bg-red-500/10"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
