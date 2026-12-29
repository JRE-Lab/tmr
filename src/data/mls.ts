// src/data/mls.ts
// MLS listing-history connector. Mirrors the BatchDataClient sandbox/live split.
//
// Sandbox mode serves committed/synthetic histories (no network, no contract).
// Live mode is a SCAFFOLD: real MLS access is gated behind an IDX/RETS data
// agreement (Spark API, MLSGrid, Trestle, CoreLogic Trestle, or the regional
// MLS's own feed), which TMR does not yet hold. Rather than silently return
// empty data and let a "no expired listings anywhere" result look real, the live
// path throws — wire `liveHistory()` to a vendor when the agreement is signed.

import type { MlsHistory } from "../types/mls";

export interface MlsTraceAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
}

export interface MlsSource {
  getHistory(propertyId: string, address?: MlsTraceAddress): Promise<MlsHistory>;
}

export interface MlsClientOptions {
  sandbox: boolean;
  /** Sandbox history map keyed by propertyId (defaults to empty). */
  histories?: Record<string, MlsHistory>;
  baseUrl?: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

const empty = (propertyId: string): MlsHistory => ({ propertyId, listings: [] });

export class MlsClient implements MlsSource {
  private readonly sandbox: boolean;
  private readonly histories: Record<string, MlsHistory>;

  constructor(opts: MlsClientOptions) {
    this.sandbox = opts.sandbox;
    this.histories = opts.histories ?? {};
  }

  async getHistory(propertyId: string, _address?: MlsTraceAddress): Promise<MlsHistory> {
    if (this.sandbox) {
      return this.histories[propertyId] ?? empty(propertyId);
    }
    return this.liveHistory(propertyId, _address);
  }

  // --- Live mode (scaffold) ---------------------------------------------------
  // Implement against the chosen MLS vendor here. Map their listing records into
  // MlsHistory (see src/types/mls.ts). Until then, fail loudly so a live run
  // never mistakes "connector not wired" for "this owner never tried to sell".
  private async liveHistory(_propertyId: string, _address?: MlsTraceAddress): Promise<MlsHistory> {
    throw new Error(
      "MLS live connector not configured — sign an IDX/RETS data agreement (Spark/MLSGrid/Trestle) and implement MlsClient.liveHistory().",
    );
  }
}
