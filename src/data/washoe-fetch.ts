// src/data/washoe-fetch.ts
// Live fetch of the Washoe County Assessor GSA_QuickInfo bulk export: download
// the .zip, unzip it (fflate — pure JS, no native dep), pick the QuickInfo
// tab-delimited member, and parse to NormalizedProperty. The exact member name
// and column header MUST be confirmed on the first real run — fetchWashoeBulk
// logs both — but the parser is header-driven so a column reorder is tolerated.

import { unzipSync, strFromU8 } from "fflate";
import type { NormalizedProperty } from "../types/property";
import { parseWashoeQuickInfo, type WashoeParseOpts } from "./washoe-parse";

const WASHOE_BULK_URL = "https://washoecounty.gov/assessor/online_data/GSA_QuickInfo.zip";

/** Unzip a GSA_QuickInfo archive and return the main tab-delimited member as text. */
export function unzipQuickInfo(zipBytes: Uint8Array): { name: string; tsv: string } {
  const files = unzipSync(zipBytes);
  const names = Object.keys(files);
  if (names.length === 0) throw new Error("GSA_QuickInfo zip has no member files (empty archive).");

  // Prefer an explicit QuickInfo member; else the largest text-ish file (the
  // Sales_dtl/readme members are smaller). Never silently pick a sales sidecar.
  const ranked = names
    .filter((n) => /\.(txt|tab|tsv|csv|dat)$/i.test(n) || !/\.(zip|pdf|xlsx?)$/i.test(n))
    .sort((a, b) => {
      const aq = /quickinfo|gsa/i.test(a) ? 1 : 0;
      const bq = /quickinfo|gsa/i.test(b) ? 1 : 0;
      if (aq !== bq) return bq - aq; // QuickInfo-named first
      return (files[b]!.length) - (files[a]!.length); // then by size
    });
  const name = ranked[0];
  if (!name) throw new Error("GSA_QuickInfo zip has no parseable text member.");
  return { name, tsv: strFromU8(files[name]!) };
}

export interface WashoeBulkOpts extends WashoeParseOpts {
  url?: string;
  fetchImpl?: typeof fetch;
}

/** Fetch + unzip + parse the Washoe assessor bulk file into NormalizedProperty[]. */
export async function fetchWashoeBulk(opts: WashoeBulkOpts = {}): Promise<NormalizedProperty[]> {
  const url = opts.url ?? WASHOE_BULK_URL;
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;

  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Washoe bulk fetch failed: ${res.status} ${res.statusText}`);
  const bytes = new Uint8Array(await res.arrayBuffer());

  const { name, tsv } = unzipQuickInfo(bytes);
  const header = tsv.slice(0, tsv.indexOf("\n")).trim();
  const props = parseWashoeQuickInfo(tsv, { highRiskZips: opts.highRiskZips });
  // No silent format drift: surface the real member + header + count so the
  // first live run confirms (or corrects) the parser's column aliases.
  // eslint-disable-next-line no-console
  console.log(`[washoe] parsed ${props.length} properties from "${name}" (header: ${header.slice(0, 200)})`);
  return props;
}
