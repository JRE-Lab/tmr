// src/scoring/interpret.ts
// The single source of truth for "what's a good score" — thresholds, labels,
// and the dual-axis quadrant. The leads table (row tone), the Propensity Field
// (quadrant washes), and the "How to read the scores" guide all read from here,
// so the meaning of a score is defined in exactly one place.
//
// Thresholds are heuristics to tune against partner outcomes (the first labels
// come from the validation cycle); keep them here, not sprinkled in the UI.

export interface Band {
  key: string;
  label: string;
  min: number; // inclusive lower bound
  blurb: string;
}

export const TRADITIONAL_BANDS: Band[] = [
  { key: "hot", label: "Hot", min: 70, blurb: "call this week" },
  { key: "warm", label: "Warm", min: 40, blurb: "worth a touch" },
  { key: "cold", label: "Cold", min: 0, blurb: "weak for a traditional listing" },
];

export const CREATIVE_LEVELS: Band[] = [
  { key: "golden", label: "Golden handcuffs", min: 80, blurb: "a low locked-in rate to inherit — strongest" },
  { key: "fits", label: "Fits", min: 50, blurb: "a creative structure works, but no rate to inherit" },
  { key: "retail", label: "Retail", min: 0, blurb: "a normal seller" },
];

export function classifyTraditional(score: number): Band {
  return TRADITIONAL_BANDS.find((b) => score >= b.min) ?? TRADITIONAL_BANDS[TRADITIONAL_BANDS.length - 1]!;
}

export function classifyCreative(score: number): Band {
  return CREATIVE_LEVELS.find((b) => score >= b.min) ?? CREATIVE_LEVELS[CREATIVE_LEVELS.length - 1]!;
}

export type QuadrantKey = "golden_handcuffs" | "hot_both" | "distress_retail" | "cold";

export const QUADRANTS: Record<QuadrantKey, { label: string; blurb: string; tone: "sage" | "brass" | "ember" | "muted" }> = {
  golden_handcuffs: { label: "Golden handcuffs", tone: "sage", blurb: "Low traditional, high creative — a weak listing lead but a great deal on terms. The edge you can't farm manually." },
  hot_both: { label: "Hot — both", tone: "brass", blurb: "Strong on every angle. Prioritize these." },
  distress_retail: { label: "Distress · retail", tone: "ember", blurb: "High traditional, low creative — list it the conventional way." },
  cold: { label: "Cold — skip", tone: "muted", blurb: "Low on both. Not now." },
};

/** Dual-axis quadrant at a 50 midpoint (>= 50 counts as the high side). */
export function quadrant(traditional: number, creative: number, midpoint = 50): QuadrantKey {
  const tHigh = traditional >= midpoint;
  const cHigh = creative >= midpoint;
  if (tHigh && cHigh) return "hot_both";
  if (!tHigh && cHigh) return "golden_handcuffs";
  if (tHigh && !cHigh) return "distress_retail";
  return "cold";
}
