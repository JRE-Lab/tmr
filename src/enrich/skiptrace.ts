// src/enrich/skiptrace.ts
// Contact enrichment with compliance filtering. Skip-trace returns numbers with
// a DNC flag; we drop DNC-listed phones (TCPA) before any number reaches the
// agent. `dncFiltered` records that scrubbing happened so the report can say so.
//
// NOTE: this is the litigation-class internal scrub. Per-tenant National DNC
// reconciliation and quiet-hours/timezone gating are enforced at SEND time
// (out of scope for this sprint — no real sends).

import type { RawSkipTrace } from "../types/property";

export interface Contact {
  phones: string[];
  /** Per-number detail (type, and — live — match confidence) so the agent knows what they're calling. */
  phoneDetails?: Array<{ number: string; type?: string }>;
  emails: string[];
  dncFiltered: boolean;
}

export interface TraceAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
}

export interface SkipTraceSource {
  skipTrace(params: {
    propertyId: string;
    address?: TraceAddress;
    name?: { first?: string; last?: string };
  }): Promise<RawSkipTrace>;
}

export async function enrichContact(
  client: SkipTraceSource,
  propertyId: string,
  address?: TraceAddress,
  name?: { first?: string; last?: string },
): Promise<Contact> {
  const raw = await client.skipTrace({ propertyId, address, name });
  const kept = raw.phones.filter((p) => !p.dnc);
  return {
    phones: kept.map((p) => p.number),
    phoneDetails: kept.map((p) => ({ number: p.number, type: p.type })),
    emails: raw.emails,
    dncFiltered: kept.length < raw.phones.length,
  };
}
