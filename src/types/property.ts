// src/types/property.ts
// Internal pipeline shapes. `RawProperty` mirrors a pragmatic subset of the
// BatchData Property Search response; `NormalizedProperty` is the canonical
// internal record every downstream stage (resolve/loan/signals/scoring) reads.

import type { MlsHistory } from "./mls";

/** Non-judicial foreclosure lifecycle stages (recorded at the county recorder). */
export type ForeclosureStage = "nod" | "lis_pendens" | "notice_of_sale" | "auction";

/** A single mortgage/lien as returned by the data vendor. */
export interface RawMortgage {
  loanType?: string; // "Conventional" | "FHA" | "VA" | "USDA" | ...
  interestRate?: number; // % APR if the vendor has it
  loanAmount?: number; // original amount at origination
  currentEstimatedBalance?: number;
  recordingDate?: string; // ISO origination date
}

/** Vendor "quick list" boolean flags (distress / opportunity markers). */
export interface RawQuickLists {
  absenteeOwner?: boolean;
  ownerOccupied?: boolean;
  outOfStateOwner?: boolean;
  vacant?: boolean;
  preforeclosure?: boolean;
  taxDelinquent?: boolean;
  freeAndClear?: boolean;
  highEquity?: boolean;
}

export interface RawProperty {
  _id: string;
  address: { street: string; city: string; state: string; zip: string; latitude?: number; longitude?: number };
  owner?: {
    fullName?: string;
    names?: string[];
    mailingAddress?: { street?: string; city?: string; state?: string; zip?: string };
  };
  valuation?: { estimatedValue?: number };
  assessment?: { assessedValue?: number };
  building?: { yearBuilt?: number };
  sale?: { lastSaleDate?: string; lastSalePrice?: number };
  openLien?: { totalOpenLienBalance?: number; mortgages?: RawMortgage[] };
  quickLists?: RawQuickLists;
  comps?: Array<{ address: string; soldPrice: number; soldDate: string }>;
}

export interface NormalizedLien {
  loanType: string; // raw vendor string; normalized to a union in loan modeling
  interestRate?: number;
  originalAmount?: number;
  estimatedBalance?: number;
  recordingDate?: string;
}

export interface NormalizedProperty {
  propertyId: string;
  address: { line1: string; city: string; state: string; zip: string };
  geo?: { lat: number; lng: number };
  owner: {
    rawNames: string[];
    mailing?: { street?: string; city?: string; state?: string; zip?: string };
  };
  estimatedValue?: number;
  assessedValue?: number;
  yearBuilt?: number;
  lastSaleDate?: string;
  lastSalePrice?: number;
  liens: NormalizedLien[];
  flags: RawQuickLists;
  /** 0-100 wildfire risk. Proxy from farm.highRiskZips until real ATTOM data is wired; undefined if truly unknown. */
  wildfireRiskScore?: number;
  comps?: Array<{ address: string; soldPrice: number; soldDate: string }>;
  /** MLS listing history (sandbox: synthetic; live: connector when wired). Drives the MLS signals. */
  mlsHistory?: MlsHistory;
  /** Staged foreclosure recording (county recorder). Drives the time-decayed foreclosure-stage signal. */
  foreclosure?: { stage: ForeclosureStage; recordedDate?: string };
}

/** Raw skip-trace result (pre-compliance-filter): phones carry a DNC flag. */
export interface RawSkipTrace {
  phones: Array<{ number: string; type?: "mobile" | "landline" | "voip"; dnc: boolean }>;
  emails: string[];
}
