import { describe, it, expect, vi } from "vitest";
import { arcgisGeocodeParcel } from "../../src/enrich/arcgis";

const LAYER = "https://wcgisweb.washoecounty.us/arcgis/rest/services/Assessor/Assessor_ParcelCentroid/MapServer/0";

function geojson(features: unknown[]) {
  return { ok: true, json: async () => ({ type: "FeatureCollection", features }) } as unknown as Response;
}

describe("arcgisGeocodeParcel (free county ArcGIS REST, x=lng y=lat)", () => {
  it("returns the centroid lat/lng for a parcel point feature", async () => {
    const fetchImpl = vi.fn(async (_u: string) =>
      geojson([{ type: "Feature", geometry: { type: "Point", coordinates: [-119.81, 39.52] }, properties: { APN: "001-234-56" } }]),
    );
    const geo = await arcgisGeocodeParcel("001-234-56", { layerUrl: LAYER, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(geo).toEqual({ lat: 39.52, lng: -119.81 });
  });

  it("computes a centroid for a polygon parcel feature", async () => {
    const ring = [[-119.8, 39.5], [-119.8, 39.6], [-119.7, 39.6], [-119.7, 39.5], [-119.8, 39.5]];
    const fetchImpl = vi.fn(async (_u: string) =>
      geojson([{ type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: {} }]),
    );
    const geo = await arcgisGeocodeParcel("x", { layerUrl: LAYER, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(geo!.lat).toBeCloseTo(39.55, 2);
    expect(geo!.lng).toBeCloseTo(-119.75, 2);
  });

  it("returns undefined on no match / error (never guesses)", async () => {
    expect(await arcgisGeocodeParcel("none", { layerUrl: LAYER, fetchImpl: (async () => geojson([])) as unknown as typeof fetch })).toBeUndefined();
    expect(
      await arcgisGeocodeParcel("err", {
        layerUrl: LAYER,
        fetchImpl: (async () => {
          throw new Error("net");
        }) as unknown as typeof fetch,
      }),
    ).toBeUndefined();
  });

  it("requests outSR=4326 geojson with the APN filter", async () => {
    const fetchImpl = vi.fn(async (_u: string) => geojson([]));
    await arcgisGeocodeParcel("001-234-56", { layerUrl: LAYER, apnField: "APN", fetchImpl: fetchImpl as unknown as typeof fetch });
    const url = String(fetchImpl.mock.calls[0]![0]);
    expect(url).toContain("outSR=4326");
    expect(url).toContain("f=geojson");
    expect(decodeURIComponent(url)).toContain("APN='001-234-56'");
  });
});
