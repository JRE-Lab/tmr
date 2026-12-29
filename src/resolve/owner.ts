// src/resolve/owner.ts
// Entity resolution: classify the owner (person / llc / trust / unknown) and
// determine absentee status. Pure function over a NormalizedProperty.

import type { NormalizedProperty } from "../types/property";

export interface ResolvedOwner {
  names: string[];
  entityType: "person" | "llc" | "trust" | "unknown";
  absentee: boolean;
  mailingZip?: string;
}

const BUSINESS = /\b(llc|l\.l\.c|inc|incorporated|corp|corporation|company|co|properties|holdings|lp|llp|partners|group|ventures|capital|investments)\b/i;
const TRUST = /\btrust\b/i;

function classify(names: string[]): ResolvedOwner["entityType"] {
  if (names.length === 0) return "unknown";
  const joined = names.join(" ");
  if (TRUST.test(joined)) return "trust";
  if (BUSINESS.test(joined)) return "llc";
  return "person";
}

export function resolveOwner(p: NormalizedProperty): ResolvedOwner {
  const names = p.owner.rawNames;
  const mailingZip = p.owner.mailing?.zip;
  const mismatch = mailingZip !== undefined && mailingZip !== p.address.zip;
  const absentee = Boolean(p.flags.absenteeOwner || p.flags.outOfStateOwner) || mismatch;

  return {
    names,
    entityType: classify(names),
    absentee,
    mailingZip,
  };
}
