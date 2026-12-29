import { describe, it, expect } from "vitest";
import { syntheticMlsHistory, buildSandboxMlsHistories } from "../../src/data/mls-sandbox";
import { mlsHistorySignals } from "../../src/signals/mls-history";

const ASOF = new Date("2026-06-01T00:00:00Z");
const IDS = Array.from({ length: 300 }, (_, i) => `g-${i}`);

describe("syntheticMlsHistory", () => {
  it("is deterministic for a given id and asOf", () => {
    const a = syntheticMlsHistory("g-42", ASOF);
    const b = syntheticMlsHistory("g-42", ASOF);
    expect(a).toEqual(b);
  });

  it("covers a believable fraction of the farm (not all, not none)", () => {
    const covered = IDS.filter((id) => syntheticMlsHistory(id, ASOF) !== null);
    const ratio = covered.length / IDS.length;
    expect(ratio).toBeGreaterThan(0.08);
    expect(ratio).toBeLessThan(0.35);
  });

  it("every covered property yields at least one MLS signal", () => {
    for (const id of IDS) {
      const h = syntheticMlsHistory(id, ASOF);
      if (h) expect(mlsHistorySignals(h, ASOF).length).toBeGreaterThan(0);
    }
  });
});

describe("buildSandboxMlsHistories", () => {
  it("returns a map keyed only by covered ids", () => {
    const map = buildSandboxMlsHistories(IDS, ASOF);
    const keys = Object.keys(map);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.length).toBeLessThan(IDS.length);
    for (const k of keys) expect(map[k]!.listings.length).toBeGreaterThan(0);
  });
});
