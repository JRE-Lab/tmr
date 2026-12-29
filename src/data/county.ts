// src/data/county.ts
// County-direct data source: the $0 public-record alternative to a paid
// aggregator for the property/owner/assessed/sales layer. Mirrors the
// BatchData/MLS connector pattern — sandbox parses a committed sample; the live
// path is gated until the real bulk-file header is verified. Tier-1 county = Washoe (Reno
// core): a nightly tab-delimited assessor bulk file + a free ArcGIS parcel layer
// for geocoding. The recorder index (foreclosure / deed-of-trust dates) is a
// separate, name-keyed feed wired later.

import type { NormalizedProperty } from "../types/property";
import { parseWashoeQuickInfo } from "./washoe-parse";
import { fetchWashoeBulk } from "./washoe-fetch";
import { arcgisGeocodeParcel } from "../enrich/arcgis";

export interface CountySource {
  readonly county: string;
  loadProperties(): Promise<NormalizedProperty[]>;
}

export interface WashoeOpts {
  sandbox: boolean;
  highRiskZips?: string[];
  /** Override the sandbox sample TSV (defaults to the committed one). */
  sampleTsv?: string;
  /** Live bulk-file URL (GSA_QuickInfo.zip) — not wired yet. */
  bulkUrl?: string;
  /** ArcGIS parcel-centroid layer for geocoding parcels missing geometry. */
  arcgisLayerUrl?: string;
  fetchImpl?: typeof fetch;
}

const WASHOE_ARCGIS_CENTROIDS =
  "https://wcgisweb.washoecounty.us/arcgis/rest/services/Assessor/Assessor_ParcelCentroid/MapServer/0";

// A tiny committed sample in the documented GSA_QuickInfo shape so the connector
// is demonstrable offline. Replace with the real nightly file in live mode.
const SAMPLE_TSV = [
  "APN\tOwnerName\tSitusAddress\tSitusCity\tSitusState\tSitusZip\tMailAddress\tMailCity\tMailState\tMailZip\tAssessedValue\tLastSaleDate\tLastSalePrice",
  "001-234-56\tSMITH JOHN & JANE\t123 Plumb Ln\tReno\tNV\t89509\t123 Plumb Ln\tReno\tNV\t89509\t180250\t2014-05-12\t295000",
  "002-345-67\tDESERT VISTA HOLDINGS LLC\t456 Vista Blvd\tSparks\tNV\t89434\tPO Box 9\tAustin\tTX\t78701\t245000\t2019-09-01\t410000",
  "003-456-78\tESTATE OF MARY ROE\t78 Skyline Dr\tReno\tNV\t89523\t12 Elsewhere Ave\tCarson City\tNV\t89701\t367500\t2003-02-20\t250000",
].join("\n");

export class WashoeCountySource implements CountySource {
  readonly county = "Washoe";
  constructor(private opts: WashoeOpts) {}

  async loadProperties(): Promise<NormalizedProperty[]> {
    if (this.opts.sandbox) {
      return parseWashoeQuickInfo(this.opts.sampleTsv ?? SAMPLE_TSV, { highRiskZips: this.opts.highRiskZips });
    }
    // Live: fetch + unzip + parse the GSA_QuickInfo bulk export. fetchWashoeBulk
    // logs the real member name + header on the first run so the parser's column
    // aliases can be confirmed/corrected. Liens/foreclosure come from the
    // recorder (a separate, name-keyed feed) — wired next.
    return fetchWashoeBulk({
      ...(this.opts.bulkUrl ? { url: this.opts.bulkUrl } : {}),
      ...(this.opts.fetchImpl ? { fetchImpl: this.opts.fetchImpl } : {}),
      ...(this.opts.highRiskZips ? { highRiskZips: this.opts.highRiskZips } : {}),
    });
  }

  /** Fill in lat/lng for parcels lacking geometry via the free ArcGIS centroid layer. */
  async geocodeMissing(properties: NormalizedProperty[]): Promise<NormalizedProperty[]> {
    const layerUrl = this.opts.arcgisLayerUrl ?? WASHOE_ARCGIS_CENTROIDS;
    for (const p of properties) {
      if (p.geo) continue;
      const geo = await arcgisGeocodeParcel(p.propertyId, { layerUrl, fetchImpl: this.opts.fetchImpl });
      if (geo) p.geo = geo;
    }
    return properties;
  }
}
