// src/scoring/quality.ts
// Per-lead data quality. A lead scored from 2 fields shouldn't look identical to
// one scored from 8 — surface that. `dataCompleteness` is the fraction of key
// fields present; `confidenceLabel` buckets it; `isContactable` says whether the
// agent can actually reach them. The dashboard shows these so the agent knows how
// much to trust a score and whether it's actionable.

import type { ScoredLead } from "../types/lead";

export function isContactable(lead: ScoredLead): boolean {
  return (lead.contact?.phones?.length ?? 0) + (lead.contact?.emails?.length ?? 0) > 0;
}

export function dataCompleteness(lead: ScoredLead): number {
  const checks: boolean[] = [
    lead.property.estimatedValue !== undefined,
    lead.property.yearBuilt !== undefined,
    lead.property.ownershipYears !== undefined,
    lead.property.equityPercent !== undefined,
    lead.loan?.balance !== undefined,
    lead.loan?.estimatedRate !== undefined,
    (lead.owner.names?.length ?? 0) > 0,
    (lead.signals?.length ?? 0) > 0,
    isContactable(lead),
  ];
  const present = checks.filter(Boolean).length;
  return Math.round((present / checks.length) * 100) / 100;
}

export function confidenceLabel(completeness: number): "high" | "medium" | "low" {
  if (completeness >= 0.75) return "high";
  if (completeness >= 0.5) return "medium";
  return "low";
}

export function leadQuality(lead: ScoredLead): { completeness: number; confidence: "high" | "medium" | "low"; contactable: boolean } {
  const completeness = dataCompleteness(lead);
  return { completeness, confidence: confidenceLabel(completeness), contactable: isContactable(lead) };
}
