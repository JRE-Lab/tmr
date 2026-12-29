// src/enrich/geocode.ts
// Free US Census geocoder. Live parcels that arrive without vendor lat/lng still
// need a point to pin on the map; the Census "onelineaddress" endpoint is free,
// keyless, public-domain, and covers the whole US. Returns undefined on any
// miss/error — never guesses a location. Pure aside from the injected fetch.

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeocodeAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
}

const CENSUS_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";

export async function geocodeAddress(
  addr: GeocodeAddress,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<GeoPoint | undefined> {
  const oneline = `${addr.street}, ${addr.city}, ${addr.state} ${addr.zip}`;
  const url = `${CENSUS_URL}?address=${encodeURIComponent(oneline)}&benchmark=Public_AR_Current&format=json`;

  let res: Response;
  try {
    res = await fetchImpl(url);
  } catch {
    return undefined; // network error — don't fabricate a point
  }
  if (!res.ok) return undefined;

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return undefined;
  }

  const match = (json as { result?: { addressMatches?: Array<{ coordinates?: { x?: number; y?: number } }> } })
    ?.result?.addressMatches?.[0];
  const c = match?.coordinates;
  if (c && typeof c.x === "number" && typeof c.y === "number") {
    return { lat: c.y, lng: c.x }; // Census returns x=longitude, y=latitude
  }
  return undefined;
}
