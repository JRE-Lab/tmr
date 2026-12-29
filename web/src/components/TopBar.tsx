// src/components/TopBar.tsx
// App shell top bar: TMR wordmark (Fraunces), farm name + ZIPs, a sandbox/live
// pill, last-run time, nav, and the prominent ember "Run farm" button which
// POSTs /api/runs, shows a running state, then refetches overview + leads.

import { NavLink } from "react-router-dom";
import { useOverview, useRunFarm } from "../hooks";
import { relativeTime } from "../lib/format";
import { getToken, getUser, clearSession, notifyUnauthorized } from "../lib/auth";
import { Spinner } from "./ui";

function SessionControl() {
  // Only shown when a session token exists (i.e. auth is enabled and we're in).
  if (!getToken()) return null;
  const user = getUser();
  return (
    <div className="flex items-center gap-2">
      {user && (
        <span className="hidden text-xs text-muted lg:inline" title="Signed in">
          {user}
        </span>
      )}
      <button
        onClick={() => {
          clearSession();
          notifyUnauthorized();
        }}
        className="rounded-chip border border-hairline bg-surface px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
        title="Sign out"
      >
        Sign out
      </button>
    </div>
  );
}

const NAV = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/movers", label: "Movers", end: false },
  { to: "/map", label: "Map", end: false },
];

function Nav() {
  return (
    <nav className="flex items-center gap-1" aria-label="Primary">
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          className={({ isActive }) =>
            `rounded-chip px-3 py-1.5 text-sm font-medium transition-colors ${
              isActive
                ? "border border-hairline bg-surfaceRaised text-ink shadow-stamp"
                : "border border-transparent text-muted hover:text-ink"
            }`
          }
        >
          {n.label}
        </NavLink>
      ))}
    </nav>
  );
}

export function TopBar() {
  const { data } = useOverview();
  const run = useRunFarm();
  const meta = data?.run;
  const isLive = meta?.dataMode
    ? /live/i.test(meta.dataMode)
    : false;

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-paper/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3">
        {/* Wordmark + farm meta */}
        <div className="flex items-baseline gap-3">
          <span className="font-display text-2xl font-semibold tracking-tight text-ink">
            TMR
          </span>
          <span className="hidden text-sm text-muted sm:inline">
            seller intelligence
          </span>
        </div>

        <div className="hidden h-6 w-px bg-hairline md:block" />

        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-sm font-medium text-ink">
            {meta?.farmName ?? "—"}
          </span>
          <span className="tnum truncate text-xs text-muted">
            {meta?.zips?.length ? meta.zips.join(" · ") : "no ZIPs"}
          </span>
        </div>

        {/* sandbox / live pill */}
        <span
          className={`rounded-chip border px-2 py-0.5 text-[11px] font-medium ${
            isLive
              ? "border-ember/40 bg-distressWash text-ember"
              : "border-hairline bg-surface text-muted"
          }`}
          title={`Data mode: ${meta?.dataMode ?? "unknown"} · LLM: ${meta?.llmMode ?? "unknown"}`}
        >
          {isLive ? "● live" : "○ sandbox"}
        </span>

        {/* primary nav: Dashboard / Map */}
        <div className="ml-auto md:ml-6">
          <Nav />
        </div>

        {/* last run + Run farm */}
        <div className="ml-auto flex items-center gap-3">
          <span className="tnum hidden text-xs text-muted lg:inline">
            last run {relativeTime(meta?.startedAt)}
          </span>
          <button
            onClick={() => run.mutate()}
            disabled={run.isPending}
            className="inline-flex items-center gap-2 rounded-chip bg-ember px-3.5 py-2 text-sm font-semibold text-white shadow-stamp transition-all hover:brightness-95 disabled:opacity-70"
          >
            {run.isPending ? (
              <>
                <Spinner /> Running…
              </>
            ) : (
              <>Run farm</>
            )}
          </button>
          <SessionControl />
        </div>
      </div>
    </header>
  );
}
