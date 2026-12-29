// src/scoring/breakdown.ts
// Authoritative score breakdown for the Lead detail panel. Turns the engine's
// transparent scoring into an auditable factor list — every point traces to a
// signal's weight. The frontend renders this verbatim and never re-derives the
// points factor, so the panel can never drift from the engine.

import type { ScoredLead } from "../types/lead";
import { TRADITIONAL_POINTS_PER_WEIGHT } from "./score";

export interface ScoreFactor {
  key: string;
  label: string;
  weight: number;
  points: number; // weight * pointsPerWeight, rounded
  evidence: string;
}

export interface ScoreBreakdown {
  traditional: {
    total: number; // authoritative (the lead's stored, saturated score)
    rawTotal: number; // sum of factor points pre-saturation — makes the saturation step visible
    cap: number;
    pointsPerWeight: number;
    sumWeights: number;
    factors: ScoreFactor[];
  };
  creative: {
    total: number;
    structures: string[];
    hasLowRateLockIn: boolean; // creative maxed via a structure => a low locked-in rate
  };
}

const round2 = (x: number) => Math.round(x * 100) / 100;

export function scoreBreakdown(lead: ScoredLead): ScoreBreakdown {
  const signals = lead.signals ?? [];
  const factors: ScoreFactor[] = signals
    .map((s) => ({
      key: s.key,
      label: s.label,
      weight: s.weight,
      points: Math.round(s.weight * TRADITIONAL_POINTS_PER_WEIGHT),
      evidence: s.evidence,
    }))
    .sort((a, b) => b.points - a.points || b.weight - a.weight);

  const structures = lead.creativeStructures ?? [];
  const rawTotal = factors.reduce((acc, f) => acc + f.points, 0);
  return {
    traditional: {
      total: lead.scores.traditional,
      rawTotal,
      cap: 100,
      pointsPerWeight: TRADITIONAL_POINTS_PER_WEIGHT,
      sumWeights: round2(signals.reduce((acc, s) => acc + s.weight, 0)),
      factors,
    },
    creative: {
      total: lead.scores.creative,
      structures,
      hasLowRateLockIn: lead.scores.creative >= 80 && structures.length > 0,
    },
  };
}
