// src/signals/foreclosure.ts
// Time-staged foreclosure-distress signal. Unlike the binary `pre_foreclosure`
// quick-list flag, this reads the recorded STAGE (NOD -> lis pendens -> notice of
// sale -> auction) and the recording DATE, so urgency and recency both count — a
// notice-of-sale recorded last month is a far harder clock than a 3-year-old NOD.
// Source: county-recorder foreclosure recordings (live connector / future
// ingester); falls back gracefully when the date is absent. Pure function.
//
// FAIR HOUSING: reads only recorded foreclosure stage + date — no owner attribute.

import type { Signal } from "../types/lead";
import type { ForeclosureStage } from "../types/property";
import { monthsSince, recencyFactor } from "./recency";

/** Base weight by stage — later stages are a harder, more imminent clock. */
const STAGE_BASE: Record<ForeclosureStage, number> = {
  nod: 0.9, // notice of default — the clock starts
  lis_pendens: 1.0, // judicial filing
  notice_of_sale: 1.3, // sale scheduled — imminent
  auction: 1.4, // at auction — maximal urgency
};

const STAGE_LABEL: Record<ForeclosureStage, string> = {
  nod: "Notice of Default",
  lis_pendens: "Lis Pendens",
  notice_of_sale: "Notice of Trustee Sale",
  auction: "Scheduled Auction",
};

const FRESH_WINDOW_MONTHS = 12; // within a year = actionable; older decays hard
const STALE_FACTOR = 0.3; // a stage recorded long ago still flags distress, faintly

const round2 = (x: number) => Math.round(x * 100) / 100;

export function foreclosureSignal(
  input: { stage?: ForeclosureStage; recordedDate?: string } | undefined,
  asOf: Date,
): Signal | null {
  if (!input?.stage) return null;
  const stage = input.stage;
  const base = STAGE_BASE[stage];

  // Decay by recency when a recording date is present; never guess a date.
  let weight = base;
  let recencyNote = "";
  const months = monthsSince(input.recordedDate, asOf);
  if (months !== undefined) {
    if (months > FRESH_WINDOW_MONTHS) {
      weight = round2(base * STALE_FACTOR);
      recencyNote = ` recorded ~${Math.round(months)} months ago (aging)`;
    } else {
      // fresher = closer to base, floored at 60% within the window
      weight = round2(base * (0.6 + 0.4 * recencyFactor(months, FRESH_WINDOW_MONTHS)));
      recencyNote = ` recorded ~${Math.max(0, Math.round(months))} months ago`;
    }
  }

  return {
    key: "foreclosure_stage",
    label: `Foreclosure: ${STAGE_LABEL[stage]}`,
    weight,
    evidence: `${STAGE_LABEL[stage]}${recencyNote} — a time-staged distress recording with a hard sale clock; later stages convert fastest.`,
  };
}
