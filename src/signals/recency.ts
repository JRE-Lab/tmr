// src/signals/recency.ts
// Shared time-decay helpers for signals whose strength fades with age (MLS
// listing history, foreclosure-stage recordings, future dated distress). Pure.
// Dates are passed as ISO strings; `asOf` is injected so scoring is deterministic
// and point-in-time safe. Never fabricate a date — callers pass `undefined` when
// the source has no date, and these return `undefined` so the caller can fall
// back to an un-decayed weight rather than guess.

export const MS_PER_MONTH = (365.25 / 12) * 24 * 60 * 60 * 1000;

export const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** Whole+fractional months between `iso` and `asOf`, or undefined if no/invalid date. */
export function monthsSince(iso: string | undefined, asOf: Date): number | undefined {
  if (!iso) return undefined;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return undefined;
  return (asOf.getTime() - t) / MS_PER_MONTH;
}

/** Linear recency factor 1..0 across `windowMonths` (fresher = higher, floored at 0). */
export function recencyFactor(months: number, windowMonths: number): number {
  return clamp01(1 - months / windowMonths);
}
