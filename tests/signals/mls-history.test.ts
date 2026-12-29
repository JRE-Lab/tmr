import { describe, it, expect } from "vitest";
import { mlsHistorySignals } from "../../src/signals/mls-history";
import type { MlsHistory } from "../../src/types/mls";

const ASOF = new Date("2026-06-01T00:00:00Z");

function history(listings: MlsHistory["listings"]): MlsHistory {
  return { propertyId: "p", listings };
}

function key(sigs: ReturnType<typeof mlsHistorySignals>, k: string) {
  return sigs.find((s) => s.key === k);
}

describe("mlsHistorySignals", () => {
  it("flags a recently expired listing as a motivated seller", () => {
    const sigs = mlsHistorySignals(
      history([
        { listingId: "L1", status: "expired", listDate: "2025-06-01", listPrice: 500000, statusDate: "2025-12-01" },
      ]),
      ASOF,
    );
    const s = key(sigs, "expired_listing");
    expect(s).toBeDefined();
    expect(s!.weight).toBeGreaterThan(0.7);
    expect(s!.weight).toBeLessThanOrEqual(0.9);
  });

  it("ignores an expired listing that is too old to be actionable", () => {
    const sigs = mlsHistorySignals(
      history([
        { listingId: "L1", status: "expired", listDate: "2020-01-01", listPrice: 400000, statusDate: "2020-06-01" },
      ]),
      ASOF,
    );
    expect(key(sigs, "expired_listing")).toBeUndefined();
  });

  it("flags a recently withdrawn (or cancelled) listing", () => {
    const sigs = mlsHistorySignals(
      history([
        { listingId: "L1", status: "withdrawn", listDate: "2026-01-01", listPrice: 600000, statusDate: "2026-03-01" },
      ]),
      ASOF,
    );
    expect(key(sigs, "withdrawn_listing")).toBeDefined();
  });

  it("flags a price reduction on the most recent listing scaled by cut depth", () => {
    const sigs = mlsHistorySignals(
      history([
        { listingId: "L1", status: "active", listDate: "2026-03-01", listPrice: 500000, closePrice: 450000 },
      ]),
      ASOF,
    );
    const s = key(sigs, "price_reduced");
    expect(s).toBeDefined();
    expect(s!.weight).toBeGreaterThanOrEqual(0.4);
    expect(s!.weight).toBeLessThanOrEqual(0.8);
  });

  it("does not flag a trivial (<2%) price change", () => {
    const sigs = mlsHistorySignals(
      history([
        { listingId: "L1", status: "active", listDate: "2026-03-01", listPrice: 500000, closePrice: 495000 },
      ]),
      ASOF,
    );
    expect(key(sigs, "price_reduced")).toBeUndefined();
  });

  it("flags a relisted property (listed 2+ times in the recent window)", () => {
    const sigs = mlsHistorySignals(
      history([
        { listingId: "L1", status: "expired", listDate: "2024-04-01", listPrice: 500000, statusDate: "2024-10-01" },
        { listingId: "L2", status: "active", listDate: "2026-02-01", listPrice: 510000 },
      ]),
      ASOF,
    );
    expect(key(sigs, "relisted")).toBeDefined();
  });

  it("returns no failed-to-sell signal for a clean, long-ago sale", () => {
    const sigs = mlsHistorySignals(
      history([
        { listingId: "L1", status: "sold", listDate: "2019-05-01", listPrice: 300000, statusDate: "2019-07-01", closePrice: 300000 },
      ]),
      ASOF,
    );
    expect(key(sigs, "expired_listing")).toBeUndefined();
    expect(key(sigs, "withdrawn_listing")).toBeUndefined();
    expect(key(sigs, "price_reduced")).toBeUndefined();
    expect(key(sigs, "relisted")).toBeUndefined();
  });

  it("returns an empty array for a property with no listing history", () => {
    expect(mlsHistorySignals(history([]), ASOF)).toEqual([]);
  });
});
