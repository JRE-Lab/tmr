// src/lib/format.ts
// Display formatters and the quadrant/tone color mapping. Colors carry meaning,
// so the mapping lives in one place and is read by chips, bars, and the scatter.

import type { Address, QuadrantKey } from "../api";

export function fmtMoney(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  return v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

export function fmtMoneyCompact(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  if (Math.abs(v) >= 1000) {
    return "$" + (v / 1000).toFixed(v >= 100000 ? 0 : 1) + "k";
  }
  return "$" + Math.round(v);
}

export function fmtAddress(a: Address): string {
  return `${a.line1}, ${a.city}, ${a.state} ${a.zip}`;
}

export function fmtPct(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  // engine stores completeness as a 0–1 fraction
  const pct = v <= 1 ? v * 100 : v;
  return `${Math.round(pct)}%`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const diff = Date.now() - d.getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

// Token hex values mirrored from tailwind.config.js / index.css.
export const tokens = {
  paper: "#F4EFE6",
  surface: "#FBF8F1",
  surfaceRaised: "#FFFFFF",
  ink: "#211C16",
  muted: "#8A8275",
  hairline: "#E4DCCC",
  ember: "#C45B28",
  sage: "#5C7A53",
  brass: "#C79A3A",
  danger: "#A8341F",
  goldenWash: "#EAF0E2",
  distressWash: "#F6E7DC",
} as const;

export const quadrantColor: Record<QuadrantKey, string> = {
  golden_handcuffs: tokens.sage,
  hot_both: tokens.brass,
  distress_retail: tokens.ember,
  cold: tokens.muted,
};

export const quadrantLabel: Record<QuadrantKey, string> = {
  golden_handcuffs: "Golden handcuffs",
  hot_both: "Hot — both",
  distress_retail: "Distress · retail",
  cold: "Cold — skip",
};

// Humanize a snake_case / kebab structure key into a chip label.
export function humanize(s: string): string {
  return s
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, n));
}
