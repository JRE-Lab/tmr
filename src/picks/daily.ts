// src/picks/daily.ts
// The daily call list: the top leads to actually reach out to today. Derived
// over the UNION of all of today's runs, so re-running the farm any number of
// times never churns or double-surfaces — it always yields the day's best picks.
// Top `primaryCount` are flagged (the "AI's top picks"); the list is capped at
// `max` per day. This is also the data source for the (future) Telegram poster.

import type { ScoredLead } from "../types/lead";

export interface DailyPick {
  lead: ScoredLead;
  priority: number; // rounded headline priority
  contactable: boolean;
  primary: boolean; // one of the top picks to emphasize
}

/** Headline priority: a lead is as good as its strongest axis, with a small bonus for being strong on both. */
export function leadPriority(lead: ScoredLead): number {
  const t = lead.scores.traditional;
  const c = lead.scores.creative;
  return Math.max(t, c) + 0.1 * Math.min(t, c);
}

function isContactable(lead: ScoredLead): boolean {
  return (lead.contact?.phones?.length ?? 0) + (lead.contact?.emails?.length ?? 0) > 0;
}

export function selectDailyPicks(
  todaysLeads: ScoredLead[],
  opts: { max?: number; primaryCount?: number } = {},
): DailyPick[] {
  const max = opts.max ?? 5;
  const primaryCount = opts.primaryCount ?? 3;

  // Dedupe by property across all of today's runs, keeping the strongest instance.
  const byId = new Map<string, ScoredLead>();
  for (const lead of todaysLeads) {
    const prev = byId.get(lead.propertyId);
    if (!prev || leadPriority(lead) > leadPriority(prev)) byId.set(lead.propertyId, lead);
  }

  const ranked = [...byId.values()].sort(
    (a, b) =>
      leadPriority(b) - leadPriority(a) ||
      b.scores.traditional + b.scores.creative - (a.scores.traditional + a.scores.creative),
  );

  return ranked.slice(0, max).map((lead, i) => ({
    lead,
    priority: Math.round(leadPriority(lead)),
    contactable: isContactable(lead),
    primary: i < primaryCount,
  }));
}
