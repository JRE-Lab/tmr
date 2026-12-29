// src/scoring/score.ts
// Deterministic, transparent dual-propensity scoring. The LLM never runs here.
//
// traditional = a linear sum of fired signal weights * a fixed points factor,
//   capped at 100. Fully explainable: every point traces to a named signal.
// creative    = the creative-fit score (Task 15), clamped. The "golden
//   handcuffs" inversion falls out naturally: a low-rate owner has few distress
//   signals (weak traditional) but a high creative fit (strong creative).

import type { Signal } from "../types/lead";

/** Per-signal contribution shown in the breakdown (raw points = weight * this). */
export const TRADITIONAL_POINTS_PER_WEIGHT = 30;

/**
 * Saturating link constant for the traditional score. The score is
 *   100 * (1 - exp(-k * sumWeights))
 * — a monotonic curve that anchors a single unit-weight signal at 30 (continuity
 * with the old linear `sumWeights * 30`) but approaches 100 asymptotically rather
 * than hard-clamping. This keeps rank separation among strong leads: the old
 * clamp pinned every lead with sumWeights >= 3.34 at exactly 100, which collapsed
 * `leadPriority()` ranking. k = ln(1/0.7) makes `1 -> 30` exact.
 */
export const TRADITIONAL_SATURATION_K = Math.log(1 / 0.7); // ≈ 0.356675

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** Map summed signal weight to the 0-100 traditional score via the saturating link. */
export function saturateTraditional(sumWeights: number): number {
  if (sumWeights <= 0) return 0;
  return clamp(Math.round(100 * (1 - Math.exp(-TRADITIONAL_SATURATION_K * sumWeights))), 0, 100);
}

export function scoreLead(input: { signals: Signal[]; creativeScore: number }): {
  traditional: number;
  creative: number;
} {
  const sumWeights = input.signals.reduce((acc, s) => acc + s.weight, 0);
  return {
    traditional: saturateTraditional(sumWeights),
    creative: clamp(Math.round(input.creativeScore), 0, 100),
  };
}

/** Highest-weight signal keys, descending, up to n. */
export function topSignals(signals: Signal[], n = 3): string[] {
  return [...signals]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, n)
    .map((s) => s.key);
}
