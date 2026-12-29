// src/scoring/decorrelate.ts
// The traditional score is a linear sum of signal weights — but some signals
// measure overlapping things (an out-of-state owner is also absentee; a
// free-and-clear owner also has high equity). Counting both double-counts the
// same underlying fact and inflates the score. Within each correlation group we
// keep the strongest signal at full weight and DISCOUNT the rest. Pure function.

import type { Signal } from "../types/lead";

const GROUPS: string[][] = [
  ["absentee_owner", "out_of_state"], // out-of-state is a subset of absentee
  ["high_equity", "free_and_clear"], // free-and-clear implies high equity
  ["expired_listing", "withdrawn_listing", "relisted"], // all reflect "tried to sell, didn't"
  ["pre_foreclosure", "foreclosure_stage"], // the staged recording supersedes the binary flag
];
const DISCOUNT = 0.5;

const round2 = (x: number) => Math.round(x * 100) / 100;

export function decorrelateSignals(signals: Signal[]): Signal[] {
  const out = signals.map((s) => ({ ...s })); // never mutate the input
  for (const group of GROUPS) {
    const present = out.filter((s) => group.includes(s.key)).sort((a, b) => b.weight - a.weight);
    for (let i = 1; i < present.length; i++) {
      present[i]!.weight = round2(present[i]!.weight * DISCOUNT);
    }
  }
  return out;
}
