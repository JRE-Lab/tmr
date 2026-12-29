// src/calibration/calibrate.ts
// The first piece of the re-calibration loop. It does NOT retrain anything — it
// measures whether the (hand-set) scores actually predict outcomes, so we know
// if/where to retune and eventually fit a learned model. Joins outcome labels to
// scores and computes conversion lift by band. Honest about small samples.
//
// Conversion mapping for a listing agent: listed/closed = converted (positive),
// dead = lost (negative), contacted/none/unknown = unresolved (excluded — the
// jury is still out).

import { classifyTraditional, classifyCreative } from "../scoring/interpret";

export const MIN_RESOLVED_LABELS = 20; // below this, lift is noise — don't pretend otherwise

export type Conversion = "positive" | "negative" | "unresolved";

export function outcomeToConversion(status: string | null | undefined): Conversion {
  if (status === "listed" || status === "closed") return "positive";
  if (status === "dead") return "negative";
  return "unresolved";
}

export interface LabeledLead {
  traditional: number;
  creative: number;
  outcome: string | null | undefined;
}

export interface BandStat {
  band: string;
  n: number;
  conversions: number;
  conversionRate: number;
  lift: number; // conversionRate / baseRate (1 = no signal, >1 = the band predicts)
}

export interface CalibrationReport {
  ready: boolean;
  minRequired: number;
  total: number;
  resolved: number;
  positives: number;
  baseRate: number;
  traditionalBands: BandStat[];
  creativeLevels: BandStat[];
  note: string;
}

function bandStats(
  resolved: Array<{ key: string; positive: boolean }>,
  baseRate: number,
  order: string[],
): BandStat[] {
  return order.map((band) => {
    const inBand = resolved.filter((r) => r.key === band);
    const conversions = inBand.filter((r) => r.positive).length;
    const rate = inBand.length > 0 ? conversions / inBand.length : 0;
    return {
      band,
      n: inBand.length,
      conversions,
      conversionRate: rate,
      lift: baseRate > 0 ? rate / baseRate : 0,
    };
  });
}

export function calibrate(labels: LabeledLead[]): CalibrationReport {
  const resolved = labels
    .map((l) => ({ l, c: outcomeToConversion(l.outcome) }))
    .filter((x) => x.c !== "unresolved")
    .map((x) => ({ lead: x.l, positive: x.c === "positive" }));

  const positives = resolved.filter((r) => r.positive).length;
  const baseRate = resolved.length > 0 ? positives / resolved.length : 0;
  const ready = resolved.length >= MIN_RESOLVED_LABELS;

  const tRes = resolved.map((r) => ({ key: classifyTraditional(r.lead.traditional).key, positive: r.positive }));
  const cRes = resolved.map((r) => ({ key: classifyCreative(r.lead.creative).key, positive: r.positive }));

  return {
    ready,
    minRequired: MIN_RESOLVED_LABELS,
    total: labels.length,
    resolved: resolved.length,
    positives,
    baseRate,
    traditionalBands: bandStats(tRes, baseRate, ["hot", "warm", "cold"]),
    creativeLevels: bandStats(cRes, baseRate, ["golden", "fits", "retail"]),
    note: ready
      ? "Lift > 1 in the hot/golden bands means the score predicts outcomes. Persistent lift <= 1 means retune those weights."
      : `Capturing labels. Need ${MIN_RESOLVED_LABELS} resolved (listed/closed/dead) outcomes before lift is meaningful; have ${resolved.length}.`,
  };
}
