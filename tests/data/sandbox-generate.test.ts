import { describe, it, expect } from "vitest";
import { generateSandboxProperties, geoForZip, withGeoIfMissing } from "../../src/data/sandbox-generate";
import { SANDBOX_PROPERTIES } from "../../src/data/batchdata";

describe("generateSandboxProperties", () => {
  it("generates exactly n properties with stable ids", () => {
    const { properties } = generateSandboxProperties(50);
    expect(properties).toHaveLength(50);
    expect(properties[0]!._id).toBe("g-1");
    expect(properties[49]!._id).toBe("g-50");
  });

  it("is deterministic (same seed -> identical output)", () => {
    expect(JSON.stringify(generateSandboxProperties(30))).toBe(JSON.stringify(generateSandboxProperties(30)));
  });

  it("gives every property a lat/lng inside the Reno 100-mile region", () => {
    const { properties } = generateSandboxProperties(100);
    for (const p of properties) {
      expect(p.address.latitude).toBeGreaterThan(38.8);
      expect(p.address.latitude).toBeLessThan(39.75);
      expect(p.address.longitude).toBeGreaterThan(-120.3);
      expect(p.address.longitude).toBeLessThan(-118.6);
    }
  });

  it("spans the region — includes Sparks and Spanish Springs, not just Reno", () => {
    const cities = new Set(generateSandboxProperties(250).properties.map((p) => p.address.city));
    expect(cities.has("Sparks")).toBe(true);
    expect(cities.has("Spanish Springs")).toBe(true);
    expect(cities.size).toBeGreaterThan(4);
  });

  it("produces variety — some free-and-clear, some low-rate locked-in", () => {
    const { properties } = generateSandboxProperties(200);
    const freeAndClear = properties.filter((p) => p.openLien?.mortgages?.length === 0).length;
    const lowRate = properties.filter((p) => (p.openLien?.mortgages?.[0]?.interestRate ?? 9) <= 4.4).length;
    expect(freeAndClear).toBeGreaterThan(10);
    expect(lowRate).toBeGreaterThan(10);
  });
});

describe("withGeoIfMissing", () => {
  it("assigns coordinates when absent and preserves them when present", () => {
    const a = withGeoIfMissing({ _id: "x", address: { street: "1 St", city: "Reno", state: "NV", zip: "89509" } });
    expect(a.address.latitude).toBeGreaterThan(39.3);
    const b = withGeoIfMissing({ _id: "y", address: { street: "2 St", city: "Reno", state: "NV", zip: "89509", latitude: 1, longitude: 2 } });
    expect(b.address.latitude).toBe(1);
  });
  it("geoForZip is deterministic per seed", () => {
    expect(geoForZip("89511", 42)).toEqual(geoForZip("89511", 42));
  });
});

describe("the default sandbox farm", () => {
  it("now looks like a real run (hundreds of properties), heroes preserved", () => {
    expect(SANDBOX_PROPERTIES.length).toBeGreaterThan(250);
    expect(SANDBOX_PROPERTIES.find((p) => p._id === "p-ins-1")).toBeTruthy(); // hero kept
    expect(SANDBOX_PROPERTIES.every((p) => p.address.latitude !== undefined)).toBe(true); // all have geo
  });
});
