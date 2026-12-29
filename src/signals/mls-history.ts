// src/signals/mls-history.ts
// Deterministic seller-intelligence signals derived from MLS listing history.
// A property that was listed and FAILED to sell (expired / withdrawn) is a
// classic motivated-seller marker; price cuts and repeat relistings sharpen it.
// Pure function — no LLM, no I/O. Recency-gated so stale history doesn't fire.
//
// FAIR HOUSING: every signal here is listing-event-based (price, dates, status).
// None reference or proxy a protected class.

import type { Signal } from "../types/lead";
import type { MlsHistory, MlsListingEvent } from "../types/mls";
import { monthsSince, recencyFactor as recency, clamp01 } from "./recency";

const RECENT_MONTHS = 18; // a failed listing older than this is not actionable
const RELIST_WINDOW_MONTHS = 36; // count listing attempts within 3 years
const MIN_PRICE_CUT = 0.02; // ignore <2% noise
const FULL_PRICE_CUT = 0.15; // a 15%+ cut maxes the signal

const round2 = (x: number) => Math.round(x * 100) / 100;

export function mlsHistorySignals(history: MlsHistory, asOf: Date): Signal[] {
  const out: Signal[] = [];
  const listings = history.listings;
  if (listings.length === 0) return out;

  // --- Failed-to-sell: most recent expired listing inside the window. ---
  const expired = recentTerminal(listings, asOf, ["expired"]);
  if (expired) {
    const months = monthsSince(expired.statusDate ?? expired.listDate, asOf)!;
    out.push({
      key: "expired_listing",
      label: "Expired listing",
      weight: round2(0.6 + 0.3 * recency(months, RECENT_MONTHS)),
      evidence: `Listed and expired ~${Math.round(months)} months ago without selling — the owner wanted out and the market (or price) failed them.`,
    });
  }

  // --- Failed-to-sell: most recent withdrawn/cancelled listing inside window. ---
  const pulled = recentTerminal(listings, asOf, ["withdrawn", "cancelled"]);
  if (pulled) {
    const months = monthsSince(pulled.statusDate ?? pulled.listDate, asOf)!;
    out.push({
      key: "withdrawn_listing",
      label: "Withdrawn listing",
      weight: round2(0.5 + 0.2 * recency(months, RECENT_MONTHS)),
      evidence: `Pulled a listing ~${Math.round(months)} months ago (withdrawn/cancelled) — intent to sell that stalled; often re-approachable off-market.`,
    });
  }

  // --- Price reduction on the most recent listing. ---
  const latest = [...listings].sort(byListDateDesc)[0];
  if (latest && latest.closePrice !== undefined && latest.closePrice < latest.listPrice && latest.status !== "sold") {
    const cut = (latest.listPrice - latest.closePrice) / latest.listPrice;
    if (cut >= MIN_PRICE_CUT) {
      const intensity = clamp01((cut - MIN_PRICE_CUT) / (FULL_PRICE_CUT - MIN_PRICE_CUT));
      out.push({
        key: "price_reduced",
        label: "Price reduced",
        weight: round2(0.4 + 0.4 * intensity),
        evidence: `Asking price cut ${Math.round(cut * 100)}% from list — a motivated seller chasing the market down.`,
      });
    }
  }

  // --- Relisted: 2+ listing attempts within the relist window. ---
  const attempts = listings.filter((l) => {
    const m = monthsSince(l.listDate, asOf);
    return m !== undefined && m <= RELIST_WINDOW_MONTHS;
  }).length;
  if (attempts >= 2) {
    out.push({
      key: "relisted",
      label: "Relisted",
      weight: 0.5,
      evidence: `Listed ${attempts} times in the last 3 years — persistent intent to sell that hasn't closed.`,
    });
  }

  return out;
}

function byListDateDesc(a: MlsListingEvent, b: MlsListingEvent): number {
  return new Date(b.listDate).getTime() - new Date(a.listDate).getTime();
}

/** The most recent listing whose terminal status is in `statuses` and is inside the recency window. */
function recentTerminal(
  listings: MlsListingEvent[],
  asOf: Date,
  statuses: MlsListingEvent["status"][],
): MlsListingEvent | undefined {
  const candidates = listings
    .filter((l) => statuses.includes(l.status))
    .filter((l) => {
      const m = monthsSince(l.statusDate ?? l.listDate, asOf);
      return m !== undefined && m <= RECENT_MONTHS;
    })
    .sort((a, b) => {
      const am = monthsSince(a.statusDate ?? a.listDate, asOf)!;
      const bm = monthsSince(b.statusDate ?? b.listDate, asOf)!;
      return am - bm; // most recent first
    });
  return candidates[0];
}
