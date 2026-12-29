// src/data/loaders.ts
// Property loaders make the pipeline data-source-agnostic: runSlice asks a
// PropertyLoader for normalized properties and (optionally) a skip-trace source,
// without caring whether they came from BatchData or the free county-direct path.
//
//   batchDataLoader — BatchData search + normalize (+ sandbox MLS/foreclosure);
//                     carries a skip-trace source (contacts).
//   countyLoader    — Washoe assessor bulk + recorder enrich (foreclosure + DoT
//                     origination); NO skip-trace (county data has no contacts —
//                     those still need a paid vendor).

import type { Farm } from "../config/farm";
import type { NormalizedProperty } from "../types/property";
import type { SkipTraceSource } from "../enrich/skiptrace";
import { BatchDataClient } from "./batchdata";
import { normalizeProperty } from "../normalize/property";
import { buildSandboxMlsHistories } from "./mls-sandbox";
import { syntheticForeclosure } from "./foreclosure-sandbox";
import { WashoeCountySource } from "./county";
import { WashoeRecorderSource, washoeIcrisConfig, type RecorderDoc } from "./recorder";
import { enrichFromRecorder } from "./recorder-enrich";

export interface PropertyLoader {
  readonly mode: string;
  load(farm: Farm, asOf: Date): Promise<NormalizedProperty[]>;
  /** Contacts source, or undefined when the data path has none (county). */
  skipTrace?: SkipTraceSource;
  /** Whether ranked parcels may lack geo and should be Census-geocoded. */
  geocodeMissing: boolean;
}

export function batchDataLoader(client: BatchDataClient, sandbox: boolean): PropertyLoader {
  return {
    mode: sandbox ? "batchdata-sandbox" : "batchdata-live",
    skipTrace: client,
    geocodeMissing: !sandbox,
    async load(farm, asOf) {
      const session = client.newSession();
      const raw = await client.searchProperties({ zips: farm.zips, session });
      const normalized = raw.map((r) => normalizeProperty(r, { highRiskZips: farm.highRiskZips }));
      if (sandbox) {
        const histories = buildSandboxMlsHistories(normalized.map((p) => p.propertyId), asOf);
        for (const p of normalized) {
          const h = histories[p.propertyId];
          if (h) p.mlsHistory = h;
          if (p.flags.preforeclosure) p.foreclosure = syntheticForeclosure(p.propertyId, asOf);
        }
      }
      return normalized;
    },
  };
}

export interface CountyLoaderOpts {
  /** Live assessor bulk URL; unset => sandbox sample. */
  bulkUrl?: string;
  /** Sandbox recorder fixtures keyed by owner name (foreclosure / DoT). */
  recorderFixtures?: Record<string, RecorderDoc[]>;
  /** Use the live (ToS-gated) recorder search instead of fixtures. */
  recorderLive?: boolean;
  fetchImpl?: typeof fetch;
}

export function countyLoader(opts: CountyLoaderOpts = {}): PropertyLoader {
  return {
    mode: opts.bulkUrl ? "county-washoe-live" : "county-washoe-sandbox",
    geocodeMissing: true,
    // No skipTrace — county records carry no contact info.
    async load(farm) {
      const src = new WashoeCountySource({
        sandbox: !opts.bulkUrl,
        ...(opts.bulkUrl ? { bulkUrl: opts.bulkUrl } : {}),
        ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
        highRiskZips: farm.highRiskZips,
      });
      const props = await src.loadProperties();
      const recorder = opts.recorderLive
        ? new WashoeRecorderSource({ sandbox: false, http: washoeIcrisConfig(opts.fetchImpl) })
        : new WashoeRecorderSource({ sandbox: true, fixtures: opts.recorderFixtures ?? {} });
      for (const p of props) await enrichFromRecorder(p, recorder);
      return props;
    },
  };
}
