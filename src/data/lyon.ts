// src/data/lyon.ts
// Lyon County (NV) county-direct connector — Tier 1, ArcGIS-based. Unlike Washoe
// (a nightly bulk TSV), Lyon's public ArcGIS parcel layer carries the assessor
// attributes (owner / mailing / assessed) directly, so the parcel features ARE
// the property records — one query, geometry included. Field names are matched by
// alias (verify against the live layer). Recorder enrichment (foreclosure / DoT)
// reuses the shared recorder feed. Liens come from the recorder, so liens=[] here.

import type { NormalizedProperty, RawQuickLists } from "../types/property";
import type { CountySource } from "./county";
import { arcgisQueryFeatures, type ArcgisFeature } from "../enrich/arcgis";

const LYON_PARCELS = "https://gis.lyon-county.org/server/rest/services/Landbase/Parcels/MapServer/0";
const NEVADA_ASSESSMENT_RATIO = 0.35;

const ALIASES = {
  apn: ["apn", "parcelid", "parcel", "parcel_no", "parcelno"],
  owner: ["owner", "ownername", "owner_name", "owner1"],
  situsAddr: ["situsaddr", "situs_addr", "siteaddr", "address", "situsaddress"],
  situsCity: ["situscity", "city"],
  situsZip: ["situszip", "zip", "zipcode"],
  mailAddr: ["mailaddr", "mail_addr", "mailingaddress", "mail_address"],
  mailCity: ["mailcity", "mailingcity"],
  mailState: ["mailstate", "mailingstate"],
  mailZip: ["mailzip", "mailingzip"],
  assessed: ["assessedvalue", "assessed", "assdvalue", "totalvalue", "total_value"],
};

function pick(props: Record<string, unknown>, aliases: string[]): string | undefined {
  const lower = new Map(Object.keys(props).map((k) => [k.toLowerCase(), k]));
  for (const a of aliases) {
    const key = lower.get(a);
    if (key !== undefined) {
      const v = props[key];
      if (v !== null && v !== undefined && String(v).trim() !== "") return String(v).trim();
    }
  }
  return undefined;
}

const num = (s?: string): number | undefined => {
  if (!s) return undefined;
  const n = Number(s.replace(/[$,]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function parseLyonFeature(feature: ArcgisFeature, opts: { highRiskZips?: string[] }): NormalizedProperty {
  const p = feature.properties;
  const highRisk = new Set(opts.highRiskZips ?? []);
  const zip = pick(p, ALIASES.situsZip) ?? "";
  const mailZip = pick(p, ALIASES.mailZip);
  const mailState = pick(p, ALIASES.mailState);

  const flags: RawQuickLists = {};
  if (mailZip && zip && mailZip !== zip) flags.absenteeOwner = true;
  if (mailState && mailState !== "NV") flags.outOfStateOwner = true;

  const assessed = num(pick(p, ALIASES.assessed));
  const mailAddr = pick(p, ALIASES.mailAddr);

  return {
    propertyId: pick(p, ALIASES.apn) ?? "",
    address: { line1: pick(p, ALIASES.situsAddr) ?? "", city: pick(p, ALIASES.situsCity) ?? "", state: "NV", zip },
    owner: {
      rawNames: [pick(p, ALIASES.owner) ?? ""].filter(Boolean),
      mailing: mailAddr ? { street: mailAddr, city: pick(p, ALIASES.mailCity), state: mailState, zip: mailZip } : undefined,
    },
    estimatedValue: assessed !== undefined ? Math.round(assessed / NEVADA_ASSESSMENT_RATIO) : undefined,
    assessedValue: assessed,
    liens: [], // recorder feed is separate
    flags,
    ...(feature.geo ? { geo: feature.geo } : {}),
    wildfireRiskScore: zip ? (highRisk.has(zip) ? 80 : 15) : undefined,
  };
}

const SAMPLE_FEATURES: ArcgisFeature[] = [
  {
    properties: { APN: "012-345-67", Owner: "RIVERA MARIA", SitusAddr: "10 River Rd", SitusCity: "Fernley", SitusZip: "89408", MailAddr: "10 River Rd", MailCity: "Fernley", MailState: "NV", MailZip: "89408", AssessedValue: 140000 },
    geo: { lat: 39.6, lng: -119.25 },
  },
  {
    properties: { APN: "020-100-15", Owner: "DAYTON HOLDINGS LLC", SitusAddr: "55 Comstock Way", SitusCity: "Dayton", SitusZip: "89403", MailAddr: "PO Box 88", MailCity: "Phoenix", MailState: "AZ", MailZip: "85001", AssessedValue: 245000 },
    geo: { lat: 39.24, lng: -119.59 },
  },
];

export interface LyonOpts {
  sandbox: boolean;
  highRiskZips?: string[];
  layerUrl?: string;
  sampleFeatures?: ArcgisFeature[];
  fetchImpl?: typeof fetch;
}

export class LyonCountySource implements CountySource {
  readonly county = "Lyon";
  constructor(private opts: LyonOpts) {}

  async loadProperties(): Promise<NormalizedProperty[]> {
    const features = this.opts.sandbox
      ? this.opts.sampleFeatures ?? SAMPLE_FEATURES
      : await arcgisQueryFeatures(this.opts.layerUrl ?? LYON_PARCELS, this.opts.fetchImpl ? { fetchImpl: this.opts.fetchImpl } : {});
    return features.map((f) => parseLyonFeature(f, { ...(this.opts.highRiskZips ? { highRiskZips: this.opts.highRiskZips } : {}) }));
  }
}
