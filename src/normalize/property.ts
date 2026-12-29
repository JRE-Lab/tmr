// src/normalize/property.ts
// Maps a raw BatchData property to the canonical NormalizedProperty. Pure and
// total: missing vendor fields become `undefined`, never guessed values.

import type { NormalizedProperty, RawProperty } from "../types/property";

// Wildfire proxy until real ATTOM/CAL FIRE per-property risk is wired. A zip in
// the farm's highRiskZips list scores HIGH; anything else scores LOW (we still
// "know" the bucket from the proxy, so it is not undefined). Replace before prod.
const PROXY_HIGH = 80;
const PROXY_LOW = 15;

export function normalizeProperty(
  raw: RawProperty,
  opts: { highRiskZips: string[] },
): NormalizedProperty {
  const rawNames =
    raw.owner?.names && raw.owner.names.length > 0
      ? raw.owner.names
      : raw.owner?.fullName
        ? [raw.owner.fullName]
        : [];

  const liens = (raw.openLien?.mortgages ?? []).map((m) => ({
    loanType: m.loanType ?? "unknown",
    interestRate: m.interestRate,
    originalAmount: m.loanAmount,
    estimatedBalance: m.currentEstimatedBalance,
    recordingDate: m.recordingDate,
  }));

  return {
    propertyId: raw._id,
    address: {
      line1: raw.address.street,
      city: raw.address.city,
      state: raw.address.state,
      zip: raw.address.zip,
    },
    geo:
      raw.address.latitude !== undefined && raw.address.longitude !== undefined
        ? { lat: raw.address.latitude, lng: raw.address.longitude }
        : undefined,
    owner: { rawNames, mailing: raw.owner?.mailingAddress },
    estimatedValue: raw.valuation?.estimatedValue,
    assessedValue: raw.assessment?.assessedValue,
    yearBuilt: raw.building?.yearBuilt,
    lastSaleDate: raw.sale?.lastSaleDate,
    lastSalePrice: raw.sale?.lastSalePrice,
    liens,
    flags: raw.quickLists ?? {},
    wildfireRiskScore: opts.highRiskZips.includes(raw.address.zip) ? PROXY_HIGH : PROXY_LOW,
    comps: raw.comps,
  };
}
