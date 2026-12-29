// src/data/washoe-parse.ts
// Parser for the Washoe County Assessor "GSA_QuickInfo" bulk export (free,
// nightly, tab-delimited): the $0 county-direct replacement for a vendor's
// property + owner + assessed-value + sales layer for the Reno core. Maps each
// row to the canonical NormalizedProperty.
//
// Header-driven (columns matched by name, case-insensitive) so a column reorder
// doesn't break it. The exact GSA_QuickInfo header MUST be verified against the
// real file. Liens come
// from the recorder (a separate feed), so `liens` is empty here. Pure.

import type { NormalizedProperty, RawQuickLists } from "../types/property";

export interface WashoeParseOpts {
  /** ZIPs flagged high wildfire risk (mirrors the normalize-stage proxy: 80 vs 15). */
  highRiskZips?: string[];
}

// Map of canonical field -> accepted header aliases (lowercased).
const COLS: Record<string, string[]> = {
  apn: ["apn", "parcelid", "parcel", "parcel_id"],
  owner: ["ownername", "owner", "owner_name"],
  situsAddress: ["situsaddress", "situs_address", "address", "siteaddress"],
  situsCity: ["situscity", "city"],
  situsState: ["situsstate", "state"],
  situsZip: ["situszip", "zip", "zipcode"],
  mailAddress: ["mailaddress", "mail_address", "mailingaddress"],
  mailCity: ["mailcity", "mailingcity"],
  mailState: ["mailstate", "mailingstate"],
  mailZip: ["mailzip", "mailingzip"],
  assessedValue: ["assessedvalue", "assessed", "assessed_value", "totalassessed"],
  lastSaleDate: ["lastsaledate", "saledate", "last_sale_date"],
  lastSalePrice: ["lastsaleprice", "saleprice", "last_sale_price"],
};

const NEVADA_ASSESSMENT_RATIO = 0.35; // assessed value is 35% of taxable market value

function buildIndex(header: string[]): Record<string, number> {
  const lower = header.map((h) => h.trim().toLowerCase());
  const idx: Record<string, number> = {};
  for (const [field, aliases] of Object.entries(COLS)) {
    const at = lower.findIndex((h) => aliases.includes(h));
    if (at >= 0) idx[field] = at;
  }
  return idx;
}

const num = (s?: string): number | undefined => {
  if (!s) return undefined;
  const n = Number(s.replace(/[$,]/g, "").trim());
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function parseWashoeQuickInfo(tsv: string, opts: WashoeParseOpts = {}): NormalizedProperty[] {
  const highRisk = new Set(opts.highRiskZips ?? []);
  const lines = tsv.split(/\r?\n/);
  const headerLine = lines.shift();
  if (!headerLine) return [];
  const idx = buildIndex(headerLine.split("\t"));
  const get = (cells: string[], field: string): string | undefined => {
    const at = idx[field];
    return at === undefined ? undefined : cells[at]?.trim() || undefined;
  };

  const out: NormalizedProperty[] = [];
  for (const line of lines) {
    if (!line.trim()) continue; // blank rows
    const cells = line.split("\t");
    const apn = get(cells, "apn");
    if (!apn) continue; // a row with no parcel id is garbage

    const zip = get(cells, "situsZip") ?? "";
    const mailState = get(cells, "mailState");
    const mailZip = get(cells, "mailZip");
    const situsState = get(cells, "situsState") ?? "NV";

    const flags: RawQuickLists = {};
    // Absentee = mailing address differs from the situs (zip is the cheap key).
    if (mailZip && zip && mailZip !== zip) flags.absenteeOwner = true;
    if (mailState && mailState !== situsState) flags.outOfStateOwner = true;

    const assessedValue = num(get(cells, "assessedValue"));
    const estimatedValue =
      assessedValue !== undefined ? Math.round(assessedValue / NEVADA_ASSESSMENT_RATIO) : undefined;

    const mailAddress = get(cells, "mailAddress");
    out.push({
      propertyId: apn,
      address: { line1: get(cells, "situsAddress") ?? "", city: get(cells, "situsCity") ?? "", state: situsState, zip },
      owner: {
        rawNames: [get(cells, "owner") ?? ""].filter(Boolean),
        mailing: mailAddress
          ? { street: mailAddress, city: get(cells, "mailCity"), state: mailState, zip: mailZip }
          : undefined,
      },
      estimatedValue,
      assessedValue,
      lastSaleDate: get(cells, "lastSaleDate"),
      lastSalePrice: num(get(cells, "lastSalePrice")),
      liens: [], // recorder feed is separate
      flags,
      wildfireRiskScore: zip ? (highRisk.has(zip) ? 80 : 15) : undefined,
    });
  }
  return out;
}
