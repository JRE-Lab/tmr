// src/types/lead.ts
// Canonical schema shared across the pipeline. Aligns with the Phase 1 spec and
// is extended by the validation sprint (Tasks 14-23) with `scores` and `loan`.

export interface Signal {
  key: string;
  label: string;
  weight: number;
  evidence: string;
}

export interface ScoredLead {
  propertyId: string;
  address: { line1: string; city: string; state: string; zip: string };
  geo?: { lat: number; lng: number };
  owner: {
    names: string[];
    entityType: "person" | "llc" | "trust" | "unknown";
    absentee: boolean;
    mailingZip?: string;
  };
  property: {
    estimatedValue?: number;
    yearBuilt?: number;
    ownershipYears?: number;
    equityPercent?: number;
    wildfireRiskScore?: number; // 0-100, from ATTOM/risk source; undefined if unknown
  };
  loan?: {
    balance?: number;
    estimatedRate?: number; // modeled, not authoritative
    estimatedMonthlyPayment?: number;
    loanType: "conventional" | "fha" | "va" | "usda" | "unknown";
    hasOpenLien: boolean;
    /** Government-backed loans (FHA/VA/USDA) are formally assumable — gates the assumption play. Always set by estimateLoan. */
    assumable?: boolean;
  };
  signals: Signal[];
  scores: { traditional: number; creative: number }; // 0-100 each
  topSignals: string[];
  /** Best-fit creative structures (from creative-fit), e.g. ["subject_to"]. */
  creativeStructures?: string[];
  contact?: { phones: string[]; phoneDetails?: Array<{ number: string; type?: string }>; emails: string[]; dncFiltered: boolean };
  comps?: Array<{ address: string; soldPrice: number; soldDate: string }>;
}
