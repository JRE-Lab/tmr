import { describe, it, expect } from "vitest";
import { syntheticForeclosure } from "../../src/data/foreclosure-sandbox";
import { foreclosureSignal } from "../../src/signals/foreclosure";

const ASOF = new Date("2026-06-01T00:00:00Z");

describe("syntheticForeclosure", () => {
  it("is deterministic for a given id and asOf", () => {
    expect(syntheticForeclosure("g-7", ASOF)).toEqual(syntheticForeclosure("g-7", ASOF));
  });

  it("produces a valid recent staged recording that fires the foreclosure signal", () => {
    const f = syntheticForeclosure("g-7", ASOF);
    expect(["nod", "lis_pendens", "notice_of_sale"]).toContain(f.stage);
    expect(f.recordedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(foreclosureSignal(f, ASOF)).not.toBeNull();
  });
});
