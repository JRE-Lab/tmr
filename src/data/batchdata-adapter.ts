// src/data/batchdata-adapter.ts
// Maps the REAL BatchData API response shape onto our canonical RawProperty /
// RawSkipTrace, so the rest of the (tested) pipeline is untouched by vendor
// quirks. Field paths are from developer.batchdata.com (see
// tests/fixtures/batchdata-real-shape.ts). Pure + defensive: any missing field
// becomes undefined/empty, never a thrown error or a guessed value.
//
// Known vendor quirks handled here:
//  - QuickList markers are TOP-LEVEL camelCase booleans, not a `quickLists` object.
//  - Owner display name is in a top-level `names[]` array; mailing is under `owner`.
//  - Year built is under `listing`; sales are in `deedHistory[]`.
//  - `mortgageHistory[]` has the ORIGINAL `loanAmount` but no current balance, so
//    we derive the current lien balance from `valuation.ltv` (preferred) or
//    `valuation.equityPercent`, and place it on the primary mortgage.
//  - Skip-trace per-phone DNC is not guaranteed; TCPA-restricted numbers are
//    filtered server-side by default. We additionally flag any per-phone `tcpa`
//    as DNC (defense in depth); the authoritative DNC scrub is at send time.

import type { RawProperty, RawSkipTrace, RawQuickLists } from "../types/property";

function ownerNames(p: any): string[] {
  if (Array.isArray(p?.names) && p.names.length > 0) {
    return p.names.map((n: any) => n?.full ?? [n?.first, n?.last].filter(Boolean).join(" ")).filter(Boolean);
  }
  if (p?.owner?.fullName) return [p.owner.fullName];
  if (Array.isArray(p?.owner?.names)) return p.owner.names;
  return [];
}

function lastSale(p: any): { lastSaleDate?: string; lastSalePrice?: number } {
  const deeds: any[] = Array.isArray(p?.deedHistory) ? p.deedHistory : [];
  if (deeds.length > 0) {
    const latest = [...deeds].sort((a, b) => String(b?.saleDate ?? "").localeCompare(String(a?.saleDate ?? "")))[0];
    return { lastSaleDate: latest?.saleDate, lastSalePrice: latest?.salePrice };
  }
  return { lastSaleDate: p?.listing?.soldDate, lastSalePrice: p?.listing?.soldPrice };
}

/** Derive the current open-lien balance (vendor omits it per-mortgage). */
function deriveLienBalance(p: any): number | undefined {
  const value = p?.valuation?.estimatedValue;
  const ltv = p?.valuation?.ltv;
  const equityPercent = p?.valuation?.equityPercent;
  if (typeof value === "number" && value > 0) {
    if (typeof ltv === "number") return Math.round((ltv / 100) * value);
    if (typeof equityPercent === "number") return Math.round((1 - equityPercent / 100) * value);
  }
  // Last resort: an aggregate balance field if the vendor provides one.
  if (typeof p?.valuation?.equityCurrentEstimatedBalance === "number") return p.valuation.equityCurrentEstimatedBalance;
  return undefined;
}

function quickLists(p: any): RawQuickLists {
  return {
    absenteeOwner: Boolean(p?.absenteeOwnerInState || p?.absenteeOwnerOutOfState),
    ownerOccupied: p?.ownerOccupied ?? undefined,
    outOfStateOwner: p?.outOfStateOwner ?? undefined,
    vacant: p?.vacant ?? undefined,
    preforeclosure: p?.preforeclosure ?? undefined,
    taxDelinquent: p?.taxDefault ?? undefined, // vendor key is `taxDefault`
    freeAndClear: p?.freeAndClear ?? undefined,
    highEquity: p?.highEquity ?? undefined,
  };
}

export function adaptBatchDataProperty(p: any): RawProperty {
  const mortgagesRaw: any[] = Array.isArray(p?.mortgageHistory) ? p.mortgageHistory : [];
  const totalBalance = mortgagesRaw.length > 0 ? deriveLienBalance(p) : 0;

  // Vendor gives original loan amounts but no per-mortgage current balance; place
  // the derived aggregate on the primary (largest original) mortgage.
  const primaryIdx = mortgagesRaw.reduce(
    (best, m, idx, arr) => ((m?.loanAmount ?? 0) > (arr[best]?.loanAmount ?? 0) ? idx : best),
    0,
  );
  const mortgages = mortgagesRaw.map((m, idx) => ({
    loanType: m?.loanType,
    interestRate: m?.interestRate,
    loanAmount: m?.loanAmount,
    currentEstimatedBalance: idx === primaryIdx ? totalBalance : undefined,
    recordingDate: m?.recordingDate,
  }));

  const sale = lastSale(p);
  const names = ownerNames(p);

  return {
    _id: p?._id ?? p?.id ?? "",
    address: {
      street: p?.address?.street ?? "",
      city: p?.address?.city ?? "",
      state: p?.address?.state ?? "",
      zip: p?.address?.zip ?? "",
      latitude: typeof p?.address?.latitude === "number" ? p.address.latitude : undefined,
      longitude: typeof p?.address?.longitude === "number" ? p.address.longitude : undefined,
    },
    owner: {
      fullName: names[0],
      names,
      mailingAddress: p?.owner?.mailingAddress
        ? {
            street: p.owner.mailingAddress.street,
            city: p.owner.mailingAddress.city,
            state: p.owner.mailingAddress.state,
            zip: p.owner.mailingAddress.zip,
          }
        : undefined,
    },
    valuation: { estimatedValue: p?.valuation?.estimatedValue },
    assessment: { assessedValue: p?.assessment?.assessedValue }, // usually absent in search; lookup endpoint needed
    building: { yearBuilt: p?.listing?.yearBuilt ?? p?.building?.yearBuilt },
    sale,
    openLien: { totalOpenLienBalance: totalBalance, mortgages },
    quickLists: quickLists(p),
  };
}

type PhoneType = "mobile" | "landline" | "voip";
function normalizePhoneType(t?: string): PhoneType | undefined {
  if (!t) return undefined;
  const s = t.toLowerCase();
  if (s.includes("mobile") || s.includes("cell")) return "mobile";
  if (s.includes("voip")) return "voip";
  if (s.includes("land")) return "landline";
  return undefined;
}

export function adaptBatchDataSkipTrace(resp: any): RawSkipTrace {
  const person = resp?.results?.persons?.[0];
  if (!person) return { phones: [], emails: [] };
  const phones = (Array.isArray(person.phoneNumbers) ? person.phoneNumbers : [])
    .filter((ph: any) => ph?.number)
    .map((ph: any) => ({
      number: ph.number,
      type: normalizePhoneType(ph.type),
      // Per-phone DNC isn't guaranteed; treat TCPA-restricted as do-not-contact.
      dnc: Boolean(ph.dnc || ph.tcpa),
    }));
  const emails = (Array.isArray(person.emails) ? person.emails : [])
    .map((e: any) => (typeof e === "string" ? e : e?.email))
    .filter(Boolean);
  return { phones, emails };
}
