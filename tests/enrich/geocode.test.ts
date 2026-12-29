import { describe, it, expect, vi } from "vitest";
import { geocodeAddress } from "../../src/enrich/geocode";

const addr = { street: "1 S Virginia St", city: "Reno", state: "NV", zip: "89501" };

function jsonResponse(body: unknown, ok = true) {
  return { ok, json: async () => body } as unknown as Response;
}

describe("geocodeAddress (US Census geocoder, free)", () => {
  it("returns lat/lng from a Census address match (x=lng, y=lat)", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ result: { addressMatches: [{ coordinates: { x: -119.81, y: 39.52 } }] } }),
    );
    const geo = await geocodeAddress(addr, fetchImpl as unknown as typeof fetch);
    expect(geo).toEqual({ lat: 39.52, lng: -119.81 });
  });

  it("returns undefined when there is no match (never guesses a location)", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ result: { addressMatches: [] } }));
    expect(await geocodeAddress(addr, fetchImpl as unknown as typeof fetch)).toBeUndefined();
  });

  it("returns undefined on a non-OK response or network error", async () => {
    expect(await geocodeAddress(addr, (async () => jsonResponse({}, false)) as unknown as typeof fetch)).toBeUndefined();
    expect(
      await geocodeAddress(addr, (async () => {
        throw new Error("network");
      }) as unknown as typeof fetch),
    ).toBeUndefined();
  });

  it("sends a one-line address to the Census endpoint", async () => {
    const fetchImpl = vi.fn(async (_url: string) => jsonResponse({ result: { addressMatches: [] } }));
    await geocodeAddress(addr, fetchImpl as unknown as typeof fetch);
    const url = String(fetchImpl.mock.calls[0]![0]);
    expect(url).toContain("geocoding.geo.census.gov");
    expect(decodeURIComponent(url)).toContain("1 S Virginia St, Reno, NV 89501");
  });
});
