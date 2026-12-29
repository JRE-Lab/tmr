// src/routes/Login.tsx
// Login splash. Full-screen, paper-toned, in the Cartographer idiom. Posts to
// /api/login, stores the returned bearer token, and signals success so the shell
// swaps in. Only ever shown when the server has auth enabled and the session is
// missing/expired.

import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { api, ApiError } from "../api";
import { setSession } from "../lib/auth";
import { Card, Spinner } from "../components/ui";

export function Login({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const res = await api.login(username.trim(), password);
      setSession(res.token, res.user);
      onSuccess();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? "Incorrect username or password."
          : "Couldn't sign in. Check your connection and try again.",
      );
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm"
      >
        <div className="mb-6 text-center">
          <div className="font-display text-3xl font-semibold tracking-tight text-ink">TMR</div>
          <div className="mt-1 text-sm text-muted">seller intelligence</div>
        </div>

        <Card className="p-6">
          <h1 className="font-display text-lg text-ink">Sign in</h1>
          <p className="mt-1 text-sm text-muted">Enter your operator credentials to open the dashboard.</p>

          <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted">Username</span>
              <input
                type="text"
                autoComplete="username"
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="rounded-chip border border-hairline bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-ember focus:ring-1 focus:ring-ember"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted">Password</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rounded-chip border border-hairline bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-ember focus:ring-1 focus:ring-ember"
              />
            </label>

            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={pending || !username || !password}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-chip bg-ember px-3.5 py-2 text-sm font-semibold text-white shadow-stamp transition-all hover:brightness-95 disabled:opacity-60"
            >
              {pending ? (
                <>
                  <Spinner /> Signing in…
                </>
              ) : (
                <>Sign in</>
              )}
            </button>
          </form>
        </Card>

        <p className="mt-4 text-center text-xs text-muted">
          Authorized access only. Activity may be logged.
        </p>
      </motion.div>
    </div>
  );
}

export default Login;
