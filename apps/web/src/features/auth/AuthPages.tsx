import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { loginSchema, registerSchema } from "@recallx/shared";
import { useAuth } from "../../app/AuthContext";
import { useTheme } from "../../app/ThemeContext";
import { ApiClientError } from "../../lib/api";

function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <div
      className="min-h-screen flex flex-col justify-center items-center px-4 py-12"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <button
        type="button"
        onClick={toggleTheme}
        className="btn-secondary fixed top-5 right-5 p-2 rounded-md"
        aria-label="Toggle color theme"
      >
        {resolvedTheme === "dark" ? (
          <Sun className="w-4 h-4" />
        ) : (
          <Moon className="w-4 h-4" />
        )}
      </button>

      <div className="w-full max-w-[400px] fade-in">
        <div className="flex items-center gap-2.5 mb-8 justify-center">
          <span
            className="w-7 h-7 rounded-md flex items-center justify-center text-sm font-semibold"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            R
          </span>
          <span className="text-lg font-semibold tracking-tight">RecallX</span>
        </div>

        <div className="surface-card rounded-xl p-7">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p
            className="mt-1.5 text-[13.5px]"
            style={{ color: "var(--text-secondary)" }}
          >
            {subtitle}
          </p>
          <div className="mt-6">{children}</div>
        </div>

        <div
          className="mt-5 text-center text-[13px]"
          style={{ color: "var(--text-secondary)" }}
        >
          {footer}
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your inputs.");
      return;
    }

    setSubmitting(true);
    try {
      await login(parsed.data);
      navigate("/", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to sign in right now.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your private learning workspace."
      footer={
        <>
          New to RecallX?{" "}
          <Link
            to="/register"
            className="font-medium underline underline-offset-4"
            style={{ color: "var(--text-primary)" }}
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="rounded-md px-3 py-2.5 text-[13px] border"
            style={{
              backgroundColor: "var(--danger-bg)",
              borderColor: "var(--danger-border)",
              color: "var(--danger-text)",
            }}
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="login-email"
            className="block text-[13px] font-medium mb-1.5"
          >
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@university.edu"
            className="w-full rounded-md border px-3 py-2 text-[14px]"
            style={{
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
            required
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-[13px] font-medium mb-1.5"
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="w-full rounded-md border px-3 py-2 text-[14px]"
            style={{
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
            required
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-primary w-full rounded-md py-2.5 text-[14px] font-medium disabled:opacity-60"
        >
          {submitting ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = registerSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your inputs.");
      return;
    }

    setSubmitting(true);
    try {
      await register(parsed.data);
      navigate("/", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to create account right now.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your workspace"
      subtitle="Keep your documents, structured lessons, and personal notes in one private place."
      footer={
        <>
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-medium underline underline-offset-4"
            style={{ color: "var(--text-primary)" }}
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="rounded-md px-3 py-2.5 text-[13px] border"
            style={{
              backgroundColor: "var(--danger-bg)",
              borderColor: "var(--danger-border)",
              color: "var(--danger-text)",
            }}
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="register-name"
            className="block text-[13px] font-medium mb-1.5"
          >
            Full name
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ananya Sharma"
            className="w-full rounded-md border px-3 py-2 text-[14px]"
            style={{
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
            required
          />
        </div>

        <div>
          <label
            htmlFor="register-email"
            className="block text-[13px] font-medium mb-1.5"
          >
            Email
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@university.edu"
            className="w-full rounded-md border px-3 py-2 text-[14px]"
            style={{
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
            required
          />
        </div>

        <div>
          <label
            htmlFor="register-password"
            className="block text-[13px] font-medium mb-1.5"
          >
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters with a number"
            className="w-full rounded-md border px-3 py-2 text-[14px]"
            style={{
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
            required
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-primary w-full rounded-md py-2.5 text-[14px] font-medium disabled:opacity-60"
        >
          {submitting ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
