import React, { useState } from "react";
import type { ThemePreference } from "@recallx/shared";
import { useAuth } from "../../app/AuthContext";
import { useTheme } from "../../app/ThemeContext";
import { ApiClientError } from "../../lib/api";

const THEME_OPTIONS: { value: ThemePreference; label: string; desc: string }[] = [
  { value: "LIGHT", label: "Light", desc: "Warm neutral paper surface." },
  { value: "DARK", label: "Dark", desc: "Restrained charcoal workspace." },
  { value: "SYSTEM", label: "System", desc: "Follows your OS preference." },
];

export function SettingsPage() {
  const { user, updateProfile } = useAuth();
  const { preference, setPreference } = useTheme();
  const [name, setName] = useState(user?.name ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setError(null);
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    try {
      await updateProfile({ name: trimmed });
      setStatus("Profile updated.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to save changes.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleThemeChange = async (next: ThemePreference) => {
    setPreference(next);
    setStatus(null);
    setError(null);
    try {
      await updateProfile({ themePreference: next });
      setStatus("Theme preference saved.");
    } catch {
      setError("Theme changed locally, but failed to persist to account.");
    }
  };

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p
          className="mt-1 text-[14px]"
          style={{ color: "var(--text-secondary)" }}
        >
          Manage your profile and workspace preferences.
        </p>
      </div>

      {status && (
        <div
          role="status"
          className="surface-subtle rounded-md px-3.5 py-2.5 text-[13px]"
        >
          {status}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border px-3.5 py-2.5 text-[13px]"
          style={{
            backgroundColor: "var(--danger-bg)",
            borderColor: "var(--danger-border)",
            color: "var(--danger-text)",
          }}
        >
          {error}
        </div>
      )}

      {/* Profile section */}
      <section className="surface-card rounded-xl p-6 space-y-4">
        <h2 className="text-[15px] font-semibold tracking-tight">Profile</h2>
        <form onSubmit={handleSaveName} className="space-y-4">
          <div>
            <label
              htmlFor="settings-email"
              className="block text-[13px] font-medium mb-1.5"
            >
              Email
            </label>
            <input
              id="settings-email"
              type="email"
              value={user?.email ?? ""}
              disabled
              className="w-full rounded-md border px-3 py-2 text-[14px] opacity-70"
              style={{
                backgroundColor: "var(--bg-subtle)",
                color: "var(--text-secondary)",
              }}
            />
          </div>

          <div>
            <label
              htmlFor="settings-name"
              className="block text-[13px] font-medium mb-1.5"
            >
              Display name
            </label>
            <input
              id="settings-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-[14px]"
              style={{
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-primary px-4 py-2 rounded-md text-[13.5px] font-medium disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save profile"}
          </button>
        </form>
      </section>

      {/* Theme section */}
      <section className="surface-card rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">
            Appearance
          </h2>
          <p
            className="text-[13px] mt-0.5"
            style={{ color: "var(--text-secondary)" }}
          >
            Saved to your account across sessions.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {THEME_OPTIONS.map((option) => {
            const active = preference === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleThemeChange(option.value)}
                className="rounded-lg border p-3.5 text-left transition-colors"
                style={{
                  backgroundColor: active
                    ? "var(--bg-subtle)"
                    : "var(--bg-surface)",
                  borderColor: active
                    ? "var(--border-strong)"
                    : "var(--border-subtle)",
                }}
              >
                <div className="text-[13.5px] font-medium">{option.label}</div>
                <div
                  className="text-[12px] mt-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  {option.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
