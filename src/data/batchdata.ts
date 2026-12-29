// src/data/batchdata.ts
// BatchData REST client. In sandbox mode it serves committed fixtures (no
// network, no billing). In live mode it calls the BatchData API. Search
// Sessions dedupe properties so a parcel is never processed/billed twice.

import type { RawProperty, RawSkipTrace } from "../types/property";
import { SANDBOX_PROPERTIES, SANDBOX_SKIPTRACE } from "./sandbox-fixtures";
import { adaptBatchDataProperty, adaptBatchDataSkipTrace } from "./batchdata-adapter";

export { SANDBOX_PROPERTIES, SANDBOX_SKIPTRACE };

export interface TraceAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
}

export interface SearchSession {
  id: string;
  seen: Set<string>;
}

export interface BatchDataClientOptions {
  apiKey: string;
  sandbox: boolean;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  /** Override the sandbox property set (defaults to the committed fixtures). */
  properties?: RawProperty[];
  /** Override the sandbox skip-trace map (defaults to the committed fixtures). */
  skipTrace?: Record<string, RawSkipTrace>;
}

const EMPTY_SKIP: RawSkipTrace = { phones: [], emails: [] };

export class BatchDataClient {
  private readonly apiKey: string;
  private readonly sandbox: boolean;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly properties: RawProperty[];
  private readonly skip: Record<string, RawSkipTrace>;
  private sessionCounter = 0;

  constructor(opts: BatchDataClientOptions) {
    this.apiKey = opts.apiKey;
    this.sandbox = opts.sandbox;
    this.baseUrl = opts.baseUrl ?? "https://api.batchdata.com/api/v1";
    this.fetchImpl = opts.fetchImpl ?? globalThis.fetch;
    this.properties = opts.properties ?? SANDBOX_PROPERTIES;
    this.skip = opts.skipTrace ?? SANDBOX_SKIPTRACE;
  }

  /** Open a Search Session. Properties already returned in this session are not re-billed. */
  newSession(): SearchSession {
    this.sessionCounter += 1;
    return { id: `sandbox-session-${this.sessionCounter}`, seen: new Set() };
  }

  async searchProperties(params: { zips: string[]; session?: SearchSession }): Promise<RawProperty[]> {
    const zips = new Set(params.zips);
    let results: RawProperty[];

    if (this.sandbox) {
      results = this.properties.filter((p) => zips.has(p.address.zip));
    } else {
      results = await this.liveSearch(params.zips);
    }

    if (params.session) {
      results = results.filter((p) => !params.session!.seen.has(p._id));
      for (const p of results) params.session.seen.add(p._id);
    }
    return results;
  }

  async skipTrace(params: {
    propertyId: string;
    address?: TraceAddress;
    name?: { first?: string; last?: string };
  }): Promise<RawSkipTrace> {
    if (this.sandbox) {
      return this.skip[params.propertyId] ?? EMPTY_SKIP;
    }
    return this.liveSkipTrace(params.address, params.name);
  }

  // --- Live mode (request shapes per developer.batchdata.com; the response is
  // mapped through ./batchdata-adapter so the rest of the pipeline is unchanged.
  // Verify the half-dozen flagged fields against a real response on first run.) -

  private async liveSearch(zips: string[]): Promise<RawProperty[]> {
    // `searchCriteria.query` is a single free-text location, so query per ZIP.
    // Page through the full result set (the API caps a page at 500); only the
    // hard safety backstop truncates, and it warns when it does.
    const TAKE = 500;
    const MAX_PER_ZIP = 10_000; // 20 pages — backstop against a runaway query
    const out: RawProperty[] = [];
    for (const zip of zips) {
      let skip = 0;
      for (;;) {
        const res = await this.fetchImpl(`${this.baseUrl}/property/search`, {
          method: "POST",
          headers: this.headers(),
          body: JSON.stringify({ searchCriteria: { query: zip }, options: { skip, take: TAKE } }),
        });
        if (!res.ok) throw new Error(`BatchData search failed for ${zip}: ${res.status} ${res.statusText}`);
        const json: any = await res.json();
        const props: any[] = json?.results?.properties ?? [];
        out.push(...props.map(adaptBatchDataProperty));
        const total = json?.results?.meta?.resultCount ?? skip + props.length;
        skip += TAKE;
        if (props.length < TAKE || skip >= total) break;
        if (skip >= MAX_PER_ZIP) {
          // eslint-disable-next-line no-console
          console.warn(`[batchdata] ZIP ${zip}: capped at ${MAX_PER_ZIP} of ${total} properties; raise MAX_PER_ZIP to ingest the rest.`);
          break;
        }
      }
    }
    return out;
  }

  private async liveSkipTrace(address?: TraceAddress, name?: { first?: string; last?: string }): Promise<RawSkipTrace> {
    if (!address) return EMPTY_SKIP; // BatchData skip-trace keys on address, not our internal id
    const request: any = { propertyAddress: address };
    if (name && (name.first || name.last)) request.name = name;
    const res = await this.fetchImpl(`${this.baseUrl}/property/skip-trace`, {
      method: "POST",
      headers: this.headers(),
      // includeTCPABlacklistedPhones:false => server-side TCPA filtering on.
      body: JSON.stringify({ requests: [request], options: { includeTCPABlacklistedPhones: false, prioritizeMobilePhones: true } }),
    });
    if (!res.ok) throw new Error(`BatchData skip-trace failed: ${res.status} ${res.statusText}`);
    return adaptBatchDataSkipTrace(await res.json());
  }

  private headers(): Record<string, string> {
    return { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` };
  }
}
