// src/signals/family-a.ts
// Family-A signals: the foundational distress / opportunity markers extracted
// from public + vendor data. Each is a pure function returning Signal | null.
// Weights are transparent inputs to the deterministic scorer (src/scoring).
//
// Fair Housing note: every signal here is strictly property-, equity-, or
// owner-status-based. None reference or proxy a protected class.

import type { Signal } from "../types/lead";
import type { ScoredLead } from "../types/lead";
import type { NormalizedProperty } from "../types/property";
import { resolveOwner, type ResolvedOwner } from "../resolve/owner";
import { estimateLoan } from "../loan/estimate";

export interface SignalContext {
  property: NormalizedProperty;
  owner: ResolvedOwner;
  loan: NonNullable<ScoredLead["loan"]>;
  equityPercent?: number;
  ownershipYears?: number;
}

const HIGH_EQUITY = 60; // percent
const LONG_TENURE = 15; // years
const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

export function ownershipYears(lastSaleDate: string | undefined, asOf: Date): number | undefined {
  if (!lastSaleDate) return undefined;
  const sold = new Date(lastSaleDate).getTime();
  if (!Number.isFinite(sold)) return undefined;
  return Math.floor((asOf.getTime() - sold) / MS_PER_YEAR);
}

export function buildSignalContext(p: NormalizedProperty, asOf: Date): SignalContext {
  const owner = resolveOwner(p);
  const { loan, equityPercent } = estimateLoan(p, asOf);
  return { property: p, owner, loan, equityPercent, ownershipYears: ownershipYears(p.lastSaleDate, asOf) };
}

type SignalFn = (c: SignalContext) => Signal | null;

const preForeclosure: SignalFn = (c) =>
  c.property.flags.preforeclosure
    ? { key: "pre_foreclosure", label: "Pre-foreclosure", weight: 1.0, evidence: "Property is flagged in pre-foreclosure (notice of default / lis pendens on record)." }
    : null;

const taxDelinquent: SignalFn = (c) =>
  c.property.flags.taxDelinquent
    ? { key: "tax_delinquent", label: "Tax delinquent", weight: 0.8, evidence: "Property carries delinquent property taxes — a common precursor to a forced sale." }
    : null;

const vacant: SignalFn = (c) =>
  c.property.flags.vacant
    ? { key: "vacant", label: "Vacant", weight: 0.7, evidence: "Property appears vacant (USPS/utility vacancy indicators) — owner is carrying an unused asset." }
    : null;

const absenteeOwner: SignalFn = (c) =>
  c.owner.absentee
    ? { key: "absentee_owner", label: "Absentee owner", weight: 0.5, evidence: `Owner mails elsewhere${c.owner.mailingZip ? ` (mailing ZIP ${c.owner.mailingZip})` : ""}; absentee owners convert at higher rates.` }
    : null;

const outOfState: SignalFn = (c) =>
  c.property.flags.outOfStateOwner
    ? { key: "out_of_state", label: "Out-of-state owner", weight: 0.5, evidence: "Owner's mailing address is out of state — often a tired landlord or inherited holding." }
    : null;

const highEquity: SignalFn = (c) =>
  c.equityPercent !== undefined && c.equityPercent >= HIGH_EQUITY
    ? { key: "high_equity", label: "High equity", weight: 0.5 + 0.5 * Math.min(1, (c.equityPercent - HIGH_EQUITY) / (100 - HIGH_EQUITY)), evidence: `Estimated equity ${c.equityPercent}% — ample room to transact and net proceeds.` }
    : null;

const longTenure: SignalFn = (c) =>
  c.ownershipYears !== undefined && c.ownershipYears >= LONG_TENURE
    ? { key: "long_tenure", label: "Long tenure", weight: 0.4, evidence: `Owned ~${c.ownershipYears} years — lifecycle stage correlates with a move (downsizing, estate, relocation).` }
    : null;

const freeAndClear: SignalFn = (c) =>
  !c.loan.hasOpenLien
    ? { key: "free_and_clear", label: "Free and clear", weight: 0.4, evidence: "No open mortgage — flexible on price and terms; strong seller-finance candidate." }
    : null;

// Probate/estate ownership is a property-OWNERSHIP status (owner of record is an
// estate), not a protected class — Fair Housing safe. A classic motivated-seller
// signal: heirs typically want to liquidate.
const estateOwned: SignalFn = (c) =>
  c.owner.names.some((n) => /\bestate\b/i.test(n))
    ? { key: "estate_owned", label: "Estate / probate owner", weight: 0.7, evidence: "Owner of record is an estate ('Estate of …') — often a probate sale with heirs motivated to liquidate the property." }
    : null;

const FAMILY_A: SignalFn[] = [
  preForeclosure,
  taxDelinquent,
  vacant,
  absenteeOwner,
  outOfState,
  highEquity,
  longTenure,
  freeAndClear,
  estateOwned,
];

export function familyASignals(c: SignalContext): Signal[] {
  return FAMILY_A.map((fn) => fn(c)).filter((s): s is Signal => s !== null);
}
