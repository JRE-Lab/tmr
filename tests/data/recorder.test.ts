import { describe, it, expect, vi } from "vitest";
import { WashoeRecorderSource, washoeIcrisConfig, type RecorderDoc } from "../../src/data/recorder";
import { enrichFromRecorder } from "../../src/data/recorder-enrich";
import type { NormalizedProperty } from "../../src/types/property";

function prop(owner: string): NormalizedProperty {
  return {
    propertyId: "001-234-56",
    address: { line1: "123 Plumb Ln", city: "Reno", state: "NV", zip: "89509" },
    owner: { rawNames: [owner] },
    estimatedValue: 500_000,
    liens: [],
    flags: {},
  };
}

const docs: Record<string, RecorderDoc[]> = {
  "SMITH JOHN": [
    { type: "deed_of_trust", recordedDate: "2021-07-15" },
    { type: "notice_of_default", recordedDate: "2026-02-01" },
  ],
};

describe("WashoeRecorderSource (sandbox)", () => {
  it("returns fixtures for a known owner (name-normalized) and empty for unknown", async () => {
    const src = new WashoeRecorderSource({ sandbox: true, fixtures: docs });
    expect(await src.searchByName("Smith, John")).toHaveLength(2); // normalized match
    expect(await src.searchByName("Nobody")).toEqual([]);
  });

  it("live search without an http config fails loudly (name-keyed UI, no API, ToS-gated)", async () => {
    const src = new WashoeRecorderSource({ sandbox: false });
    await expect(src.searchByName("anyone")).rejects.toThrow(/config|ToS|API/i);
  });

  it("live search via the ICRIS http config fetches + parses results", async () => {
    const fetchImpl = vi.fn(async (_u: string) => ({
      ok: true,
      text: async () => `<table><tr><td>2026-03-01</td><td>NOTICE OF DEFAULT</td></tr></table>`,
    } as unknown as Response));
    const src = new WashoeRecorderSource({ sandbox: false, http: washoeIcrisConfig(fetchImpl as unknown as typeof fetch) });
    expect(await src.searchByName("Smith John")).toEqual([{ type: "notice_of_default", recordedDate: "2026-03-01" }]);
  });
});

describe("enrichFromRecorder", () => {
  it("attaches the foreclosure stage and the DoT origination date to the property", async () => {
    const src = new WashoeRecorderSource({ sandbox: true, fixtures: docs });
    const p = await enrichFromRecorder(prop("SMITH JOHN"), src);
    expect(p.foreclosure).toEqual({ stage: "nod", recordedDate: "2026-02-01" });
    expect(p.liens[0]?.recordingDate).toBe("2021-07-15"); // origination -> models the rate
  });

  it("leaves a property untouched when the owner has no recorded documents", async () => {
    const src = new WashoeRecorderSource({ sandbox: true, fixtures: docs });
    const p = await enrichFromRecorder(prop("Jane Doe"), src);
    expect(p.foreclosure).toBeUndefined();
    expect(p.liens).toHaveLength(0);
  });
});
