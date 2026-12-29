import { describe, it, expect, vi } from "vitest";
import { BatchDataClient, SANDBOX_PROPERTIES } from "../../src/data/batchdata";
import type { RawProperty, RawSkipTrace } from "../../src/types/property";

const fixtures: RawProperty[] = [
  { _id: "a", address: { street: "1 A St", city: "Reno", state: "NV", zip: "89511" } },
  { _id: "b", address: { street: "2 B St", city: "Reno", state: "NV", zip: "89511" } },
  { _id: "c", address: { street: "3 C St", city: "Reno", state: "NV", zip: "89519" } },
];
const skip: Record<string, RawSkipTrace> = {
  a: { phones: [{ number: "+17750000001", dnc: false }], emails: ["a@example.com"] },
};

describe("BatchDataClient (sandbox)", () => {
  it("returns fixture properties matching the requested zips", async () => {
    const c = new BatchDataClient({ apiKey: "", sandbox: true, properties: fixtures });
    const res = await c.searchProperties({ zips: ["89511"] });
    expect(res.length).toBe(2);
    expect(res.every((p) => p.address.zip === "89511")).toBe(true);
  });

  it("never touches the network in sandbox mode", async () => {
    const fetchSpy = vi.fn();
    const c = new BatchDataClient({ apiKey: "", sandbox: true, properties: fixtures, fetchImpl: fetchSpy as any });
    await c.searchProperties({ zips: ["89511"] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("dedupes within a Search Session so a property is not billed twice", async () => {
    const c = new BatchDataClient({ apiKey: "", sandbox: true, properties: fixtures });
    const session = c.newSession();
    const first = await c.searchProperties({ zips: ["89511"], session });
    const second = await c.searchProperties({ zips: ["89511"], session });
    expect(first.length).toBe(2);
    expect(second.length).toBe(0);
  });

  it("skip-traces a known property from fixtures", async () => {
    const c = new BatchDataClient({ apiKey: "", sandbox: true, properties: fixtures, skipTrace: skip });
    const r = await c.skipTrace({ propertyId: "a" });
    expect(r.phones.length + r.emails.length).toBeGreaterThan(0);
  });

  it("returns an empty skip-trace for an unknown property (never invents contacts)", async () => {
    const c = new BatchDataClient({ apiKey: "", sandbox: true, properties: fixtures, skipTrace: skip });
    const r = await c.skipTrace({ propertyId: "zzz" });
    expect(r.phones).toHaveLength(0);
    expect(r.emails).toHaveLength(0);
  });

  it("ships a non-empty default sandbox fixture set", () => {
    expect(SANDBOX_PROPERTIES.length).toBeGreaterThan(5);
  });
});

describe("BatchDataClient (live pagination)", () => {
  const pageBody = (ids: string[], total: number) => ({
    ok: true,
    json: async () => ({
      results: {
        properties: ids.map((id) => ({ _id: id, address: { street: id, city: "Reno", state: "NV", zip: "89511" } })),
        meta: { resultCount: total },
      },
    }),
  });

  it("paginates past the 500 page size instead of silently truncating", async () => {
    let call = 0;
    const fetchImpl = vi.fn(async () => {
      call += 1;
      const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${(call - 1) * 500 + i}`);
      return (call === 1 ? pageBody(ids(500), 750) : pageBody(ids(250), 750)) as unknown as Response;
    });
    const c = new BatchDataClient({ apiKey: "k", sandbox: false, fetchImpl: fetchImpl as unknown as typeof fetch });
    const res = await c.searchProperties({ zips: ["89511"] });
    expect(res.length).toBe(750);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("stops after a single page when the result fits", async () => {
    const fetchImpl = vi.fn(async () => pageBody(["a", "b"], 2) as unknown as Response);
    const c = new BatchDataClient({ apiKey: "k", sandbox: false, fetchImpl: fetchImpl as unknown as typeof fetch });
    const res = await c.searchProperties({ zips: ["89511"] });
    expect(res.length).toBe(2);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
