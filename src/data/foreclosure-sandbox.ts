// src/data/foreclosure-sandbox.ts
// Deterministic synthetic foreclosure recordings for sandbox properties already
// flagged pre-foreclosure. The real source is the county recorder (live connector
// / future ingester); this lets the dashboard demonstrate the time-staged
// foreclosure signal until that is wired. Pure hash -> reproducible, no drift.

import type { ForeclosureStage } from "../types/property";
import { fnv1a } from "./hash";

const MS_PER_MONTH = (365.25 / 12) * 24 * 60 * 60 * 1000;
const STAGES: ForeclosureStage[] = ["nod", "lis_pendens", "notice_of_sale"];

/** A deterministic {stage, recordedDate} for a pre-foreclosure-flagged property. */
export function syntheticForeclosure(propertyId: string, asOf: Date): { stage: ForeclosureStage; recordedDate: string } {
  const h = fnv1a(propertyId);
  const stage = STAGES[h % STAGES.length]!;
  const monthsAgo = 1 + ((h >>> 8) % 10); // 1..10 months ago — recent, actionable
  const recordedDate = new Date(asOf.getTime() - monthsAgo * MS_PER_MONTH).toISOString().slice(0, 10);
  return { stage, recordedDate };
}
