// src/data/recorder.ts
// County-recorder feed: the free index of recorded documents that carries the two
// highest-value seller signals the assessor file lacks — foreclosure recordings
// (NOD / Notice of Trustee Sale, with dates) and deed-of-trust ORIGINATION dates
// (the rate-gap proxy). Every NV/CA recorder index is NAME-KEYED, not parcel-
// keyed, so the source is searched by owner name (from the free assessor file)
// and joined back to the parcel.
//
// Live access is a search-UI portal with no API (Washoe = ICRIS): automated
// querying carries ToS/throttling caveats, so the live path is gated until
// explicitly enabled, exactly like the MLS connector. Sandbox serves fixtures.

import { HttpRecorderSource, type RecorderHttpConfig } from "./recorder-http";
import { parseIcrisHtml } from "./recorder-parse";

export type RecorderDocType =
  | "notice_of_default"
  | "lis_pendens"
  | "notice_of_trustee_sale"
  | "trustees_deed"
  | "deed_of_trust"
  | "reconveyance"
  | "grant_deed"
  | "other";

export interface RecorderDoc {
  type: RecorderDocType;
  recordedDate: string; // ISO
  instrumentNumber?: string;
  grantor?: string;
  grantee?: string;
}

export interface RecorderSource {
  readonly county: string;
  /** Recorded documents for an owner name (index is name-keyed). */
  searchByName(ownerName: string): Promise<RecorderDoc[]>;
}

export interface WashoeRecorderOpts {
  sandbox: boolean;
  /** Sandbox fixtures keyed by normalized owner name. */
  fixtures?: Record<string, RecorderDoc[]>;
  /** Live HTTP config (ICRIS) — required for the live path. */
  http?: RecorderHttpConfig;
}

/** Normalize an owner name for matching (case/spacing/punctuation-insensitive). */
export function normalizeName(name: string): string {
  return name.toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim();
}

export class WashoeRecorderSource implements RecorderSource {
  readonly county = "Washoe";
  private fixtures: Record<string, RecorderDoc[]>;
  private http?: HttpRecorderSource;

  constructor(private opts: WashoeRecorderOpts) {
    this.fixtures = {};
    for (const [k, v] of Object.entries(opts.fixtures ?? {})) this.fixtures[normalizeName(k)] = v;
    if (opts.http) this.http = new HttpRecorderSource("Washoe", opts.http);
  }

  async searchByName(ownerName: string): Promise<RecorderDoc[]> {
    if (this.opts.sandbox) {
      return this.fixtures[normalizeName(ownerName)] ?? [];
    }
    // Live ICRIS name-search via the throttled HTTP client. Requires an http
    // config (washoeIcrisConfig); without it we fail loudly rather than silently
    // returning "no foreclosure on record" for a name we never actually searched.
    if (!this.http) {
      throw new Error(
        "Washoe recorder (ICRIS) live search needs an http config (washoeIcrisConfig) — it is a name-keyed search UI with no API; confirm ToS before enabling. (the county open-data pages)",
      );
    }
    return this.http.searchByName(ownerName);
  }
}

/**
 * DRAFT ICRIS HTTP config. ⚠️ The exact search form fields/method and the result
 * table structure are UNVERIFIED — confirm against the live portal
 * (icris.washoecounty.us/ssrecorder/) before relying on it. The throttle, the
 * generic HTML parser, and the wiring are real and tested; only the request URL
 * shape here is a placeholder.
 */
export function washoeIcrisConfig(fetchImpl?: typeof fetch): RecorderHttpConfig {
  return {
    searchUrl: "https://icris.washoecounty.us/ssrecorder/",
    buildRequest(name: string) {
      return { url: `https://icris.washoecounty.us/ssrecorder/eagleweb/docSearchResults.jsp?searchType=name&name=${encodeURIComponent(name)}` };
    },
    parseDocs: parseIcrisHtml,
    minIntervalMs: 2500,
    ...(fetchImpl ? { fetchImpl } : {}),
  };
}
