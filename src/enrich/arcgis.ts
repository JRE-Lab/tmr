// src/enrich/arcgis.ts
// Free per-parcel geocoding via a county ArcGIS REST FeatureServer/MapServer
// layer (no API key). Used for counties whose parcel layer carries geometry
// (Washoe, Lyon, Placer, …) — cheaper and more precise than address geocoding.
// Queries by APN, returns the centroid lat/lng. Returns undefined on any
// miss/error — never guesses. Pure aside from the injected fetch.

import type { GeoPoint } from "./geocode";

export interface ArcgisOpts {
  layerUrl: string; // a MapServer/FeatureServer LAYER url (…/MapServer/0)
  apnField?: string; // attribute holding the parcel id (default "APN")
  fetchImpl?: typeof fetch;
}

type Ring = number[][];

function centroidOfRing(ring: Ring): GeoPoint | undefined {
  // Drop a trailing closing vertex if present, then average — adequate for a pin.
  const pts = ring.length > 1 && ring[0]![0] === ring[ring.length - 1]![0] && ring[0]![1] === ring[ring.length - 1]![1]
    ? ring.slice(0, -1)
    : ring;
  if (pts.length === 0) return undefined;
  let x = 0;
  let y = 0;
  for (const [lng, lat] of pts) {
    x += lng!;
    y += lat!;
  }
  return { lat: y / pts.length, lng: x / pts.length };
}

function pointOf(geometry: { type?: string; coordinates?: unknown }): GeoPoint | undefined {
  if (!geometry) return undefined;
  const c = geometry.coordinates as number[] | number[][][] | undefined;
  if (geometry.type === "Point" && Array.isArray(c) && typeof c[0] === "number") {
    return { lat: c[1] as number, lng: c[0] as number };
  }
  if (geometry.type === "Polygon" && Array.isArray(c) && Array.isArray((c as number[][][])[0])) {
    return centroidOfRing((c as number[][][])[0]!);
  }
  return undefined;
}

export interface ArcgisFeature {
  properties: Record<string, unknown>;
  geo?: GeoPoint;
}

/**
 * Bulk-query an ArcGIS layer's features (attributes + centroid). Used by counties
 * whose parcel layer carries the assessor attributes directly (Lyon, Placer, …)
 * — the parcel rows ARE the property records, no bulk file needed.
 */
export async function arcgisQueryFeatures(
  layerUrl: string,
  opts: { where?: string; outFields?: string; fetchImpl?: typeof fetch } = {},
): Promise<ArcgisFeature[]> {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const where = encodeURIComponent(opts.where ?? "1=1");
  const url = `${layerUrl}/query?where=${where}&outFields=${opts.outFields ?? "*"}&returnGeometry=true&outSR=4326&f=geojson`;

  let res: Response;
  try {
    res = await fetchImpl(url);
  } catch {
    return [];
  }
  if (!res.ok) throw new Error(`ArcGIS query failed: ${res.status} ${res.statusText}`);

  let json: { features?: Array<{ properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }> };
  try {
    json = (await res.json()) as typeof json;
  } catch {
    return [];
  }
  return (json.features ?? []).map((f) => {
    const geo = f.geometry ? pointOf(f.geometry) : undefined;
    return { properties: f.properties ?? {}, ...(geo ? { geo } : {}) };
  });
}

export async function arcgisGeocodeParcel(apn: string, opts: ArcgisOpts): Promise<GeoPoint | undefined> {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const field = opts.apnField ?? "APN";
  const where = encodeURIComponent(`${field}='${apn}'`);
  const url = `${opts.layerUrl}/query?where=${where}&outFields=*&returnGeometry=true&outSR=4326&f=geojson`;

  let res: Response;
  try {
    res = await fetchImpl(url);
  } catch {
    return undefined;
  }
  if (!res.ok) return undefined;

  let json: { features?: Array<{ geometry?: { type?: string; coordinates?: unknown } }> };
  try {
    json = (await res.json()) as { features?: Array<{ geometry?: { type?: string; coordinates?: unknown } }> };
  } catch {
    return undefined;
  }
  const feature = json.features?.[0];
  return feature?.geometry ? pointOf(feature.geometry) : undefined;
}
