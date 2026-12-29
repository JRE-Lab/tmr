import { describe, it, expect, vi } from "vitest";
import { parseLyonFeature, LyonCountySource } from "../../src/data/lyon";
import type { ArcgisFeature } from "../../src/enrich/arcgis";

const feat: ArcgisFeature = {
  properties: {
    APN: "012-345-67",
    Owner: "RIVERA MARIA",
    SitusAddr: "10 River Rd",
    SitusCity: "Fernley",
    SitusZip: "89408",
    MailAddr: "PO Box 5",
    MailCity: "Reno",
    MailState: "NV",
    MailZip: "89501",
    AssessedValue: 140000,
  },
  geo: { lat: 39.6, lng: -119.25 },
};

describe("parseLyonFeature", () => {
  it("maps an ArcGIS parcel feature to NormalizedProperty (Nevada assessed/0.35)", () => {
    const p = parseLyonFeature(feat, {});
    expect(p.propertyId).toBe("012-345-67");
    expect(p.owner.rawNames).toContain("RIVERA MARIA");
    expect(p.address).toMatchObject({ city: "Fernley", state: "NV", zip: "89408" });
    expect(p.estimatedValue).toBe(400000); // 140k / 0.35
    expect(p.geo).toEqual({ lat: 39.6, lng: -119.25 });
    expect(p.flags.absenteeOwner).toBe(true); // mailing zip differs from situs
  });
});

describe("LyonCountySource", () => {
  it("sandbox returns parsed sample parcels", async () => {
    const src = new LyonCountySource({ sandbox: true });
    const props = await src.loadProperties();
    expect(src.county).toBe("Lyon");
    expect(props.length).toBeGreaterThan(0);
    expect(props.every((p) => p.address.state === "NV")).toBe(true);
  });

  it("live queries the ArcGIS layer and maps the features", async () => {
    const fetchImpl = vi.fn(async (_u: string) => ({
      ok: true,
      json: async () => ({
        type: "FeatureCollection",
        features: [{ type: "Feature", geometry: { type: "Point", coordinates: [-119.25, 39.6] }, properties: feat.properties }],
      }),
    } as unknown as Response));
    const src = new LyonCountySource({ sandbox: false, fetchImpl: fetchImpl as unknown as typeof fetch });
    const props = await src.loadProperties();
    expect(props).toHaveLength(1);
    expect(props[0]!.propertyId).toBe("012-345-67");
    expect(props[0]!.geo).toEqual({ lat: 39.6, lng: -119.25 });
  });
});
