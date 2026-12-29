// src/data/mls-sandbox.ts
// Deterministic synthetic MLS histories for the sandbox farm. The real connector
// (src/data/mls.ts) is gated behind an MLS data agreement; until that is wired,
// this lets the dashboard demonstrate the expired/withdrawn/price-cut/relisted
// signals on a believable minority of the (already synthetic) sandbox leads.
//
// Same id + same asOf => same history (pure hash, no Math.random / Date.now),
// so runs are reproducible and the seed never drifts.

import type { MlsHistory, MlsListingEvent } from "../types/mls";
import { fnv1a } from "./hash";

const MS_PER_MONTH = (365.25 / 12) * 24 * 60 * 60 * 1000;
const COVERAGE = 18; // ~18% of the farm carries listing history

function isoMonthsAgo(asOf: Date, months: number): string {
  return new Date(asOf.getTime() - months * MS_PER_MONTH).toISOString().slice(0, 10);
}

/**
 * A deterministic listing history for ~COVERAGE% of property ids, or null.
 * Bucketed by hash: expired, withdrawn, or a price-cut active relist.
 */
export function syntheticMlsHistory(propertyId: string, asOf: Date): MlsHistory | null {
  const h = fnv1a(propertyId);
  const bucket = h % 100;
  if (bucket >= COVERAGE) return null;

  const listPrice = 350000 + (h % 60) * 5000; // 350k..645k, deterministic
  const recent = 3 + ((h >>> 8) % 13); // 3..15 months ago
  const id = (n: number) => `${propertyId}-L${n}`;

  let listings: MlsListingEvent[];
  if (bucket < 7) {
    // Expired without selling.
    listings = [
      { listingId: id(1), status: "expired", listDate: isoMonthsAgo(asOf, recent + 5), listPrice, statusDate: isoMonthsAgo(asOf, recent) },
    ];
  } else if (bucket < 12) {
    // Withdrawn / pulled.
    listings = [
      { listingId: id(1), status: "withdrawn", listDate: isoMonthsAgo(asOf, recent + 3), listPrice, statusDate: isoMonthsAgo(asOf, recent) },
    ];
  } else {
    // Tried before (expired), relisted now, and cutting price.
    const cut = 0.04 + ((h >>> 12) % 9) / 100; // 4%..12%
    listings = [
      { listingId: id(1), status: "expired", listDate: isoMonthsAgo(asOf, recent + 18), listPrice, statusDate: isoMonthsAgo(asOf, recent + 12) },
      { listingId: id(2), status: "active", listDate: isoMonthsAgo(asOf, recent), listPrice, closePrice: Math.round(listPrice * (1 - cut)) },
    ];
  }
  return { propertyId, listings };
}

/** Build a {propertyId -> MlsHistory} map for the covered subset of `ids`. */
export function buildSandboxMlsHistories(ids: string[], asOf: Date): Record<string, MlsHistory> {
  const out: Record<string, MlsHistory> = {};
  for (const id of ids) {
    const h = syntheticMlsHistory(id, asOf);
    if (h) out[id] = h;
  }
  return out;
}
