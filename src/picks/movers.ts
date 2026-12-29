// src/picks/movers.ts
// The "movers" feed: what changed between the two most recent runs. Joins scored
// leads by propertyId and reports score deltas + newly-fired signals, biggest
// movers first. Pure — the engine owns the scores; this only diffs two snapshots.
// Meaningful only once data actually changes between runs (the deterministic
// sandbox yields zero movers on a re-run — correctly, nothing moved).

import type { ScoredLeadRecord } from "../db/runs";

export interface Mover {
  propertyId: string;
  address: { line1: string; city: string; state: string; zip: string };
  traditional: number;
  creative: number;
  traditionalDelta: number;
  creativeDelta: number;
  isNew: boolean;
  newSignals: string[];
  topSignal: string | null;
}

const keysOf = (r?: ScoredLeadRecord): Set<string> =>
  new Set((r?.lead.signals ?? []).map((s) => s.key));

export function computeMovers(latest: ScoredLeadRecord[], prior: ScoredLeadRecord[]): Mover[] {
  const priorById = new Map(prior.map((r) => [r.propertyId, r]));
  const movers: Mover[] = [];

  for (const cur of latest) {
    const prev = priorById.get(cur.propertyId);
    const traditionalDelta = cur.traditional - (prev?.traditional ?? 0);
    const creativeDelta = cur.creative - (prev?.creative ?? 0);
    const prevKeys = keysOf(prev);
    const newSignals = [...keysOf(cur)].filter((k) => !prevKeys.has(k));
    const isNew = !prev;

    if (!isNew && traditionalDelta === 0 && creativeDelta === 0 && newSignals.length === 0) continue;

    movers.push({
      propertyId: cur.propertyId,
      address: cur.lead.address,
      traditional: cur.traditional,
      creative: cur.creative,
      traditionalDelta,
      creativeDelta,
      isNew,
      newSignals,
      topSignal: cur.topSignal ?? null,
    });
  }

  return movers.sort(
    (a, b) =>
      Math.abs(b.traditionalDelta) + Math.abs(b.creativeDelta) - (Math.abs(a.traditionalDelta) + Math.abs(a.creativeDelta)),
  );
}
