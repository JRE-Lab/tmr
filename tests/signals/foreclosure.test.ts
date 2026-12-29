import { describe, it, expect } from "vitest";
import { foreclosureSignal } from "../../src/signals/foreclosure";

const ASOF = new Date("2026-06-01T00:00:00Z");

describe("foreclosureSignal", () => {
  it("returns null when there is no staged foreclosure", () => {
    expect(foreclosureSignal(undefined, ASOF)).toBeNull();
    expect(foreclosureSignal({ stage: undefined as never }, ASOF)).toBeNull();
  });

  it("weights an imminent stage (notice_of_sale) above an early one (nod)", () => {
    const nod = foreclosureSignal({ stage: "nod", recordedDate: "2026-05-01" }, ASOF)!;
    const nts = foreclosureSignal({ stage: "notice_of_sale", recordedDate: "2026-05-01" }, ASOF)!;
    expect(nts.weight).toBeGreaterThan(nod.weight);
    expect(nts.key).toBe("foreclosure_stage");
  });

  it("decays a stale recording well below a fresh one of the same stage", () => {
    const fresh = foreclosureSignal({ stage: "notice_of_sale", recordedDate: "2026-05-01" }, ASOF)!;
    const stale = foreclosureSignal({ stage: "notice_of_sale", recordedDate: "2023-01-01" }, ASOF)!;
    expect(stale.weight).toBeLessThan(fresh.weight);
  });

  it("still fires (un-decayed) when no recording date is present — never guesses a date", () => {
    const s = foreclosureSignal({ stage: "lis_pendens" }, ASOF)!;
    expect(s).not.toBeNull();
    expect(s.weight).toBeGreaterThan(0);
    expect(s.evidence).toMatch(/foreclosure|default|sale|pend/i);
  });
});
