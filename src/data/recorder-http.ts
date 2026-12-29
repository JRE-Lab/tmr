// src/data/recorder-http.ts
// Throttled HTTP recorder source: the real machinery for querying a county
// recorder's search-UI portal (no API) and parsing the results. Politely rate-
// limited and sends an identifying User-Agent. The portal-specific request shape
// and response parser are injected via config (see washoeIcrisConfig), so the
// generic fetch+throttle is tested even though a specific portal's exact form
// fields must be confirmed against the live site before enabling.

import type { RecorderDoc, RecorderSource } from "./recorder";

const DEFAULT_UA = "TMR-research/1.0 (+public-records lookup; polite, rate-limited)";

export interface RecorderHttpConfig {
  searchUrl: string;
  buildRequest(name: string): { url: string; init?: RequestInit };
  parseDocs(body: string): RecorderDoc[];
  /** Minimum ms between requests (polite throttle). Default 2000. */
  minIntervalMs?: number;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export class HttpRecorderSource implements RecorderSource {
  readonly county: string;
  private lastAt = 0;

  constructor(county: string, private cfg: RecorderHttpConfig) {
    this.county = county;
  }

  async searchByName(name: string): Promise<RecorderDoc[]> {
    await this.throttle();
    const { url, init } = this.cfg.buildRequest(name);
    const fetchImpl = this.cfg.fetchImpl ?? globalThis.fetch;
    const res = await fetchImpl(url, {
      ...init,
      headers: { "user-agent": DEFAULT_UA, ...(init?.headers ?? {}) },
    });
    if (!res.ok) throw new Error(`${this.county} recorder search failed: ${res.status} ${res.statusText}`);
    return this.cfg.parseDocs(await res.text());
  }

  private async throttle(): Promise<void> {
    const interval = this.cfg.minIntervalMs ?? 2000;
    if (interval <= 0) return;
    const now = (this.cfg.nowMs ?? Date.now)();
    const wait = this.lastAt + interval - now;
    const sleep = this.cfg.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    if (wait > 0) await sleep(wait);
    this.lastAt = (this.cfg.nowMs ?? Date.now)();
  }
}
