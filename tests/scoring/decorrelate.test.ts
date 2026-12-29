import { describe, it, expect } from "vitest";
import { decorrelateSignals } from "../../src/scoring/decorrelate";
import type { Signal } from "../../src/types/lead";

const sig = (key: string, weight: number): Signal => ({ key, label: key, weight, evidence: "e" });

describe("decorrelateSignals", () => {
  it("discounts the weaker of a correlated pair (out_of_state overlaps absentee)", () => {
    const out = decorrelateSignals([sig("absentee_owner", 0.5), sig("out_of_state", 0.5)]);
    const oos = out.find((s) => s.key === "out_of_state")!;
    const abs = out.find((s) => s.key === "absentee_owner")!;
    expect(abs.weight).toBe(0.5); // strongest kept full
    expect(oos.weight).toBeLessThan(0.5); // overlapping one discounted
  });

  it("discounts free_and_clear when high_equity is already counting the equity", () => {
    const out = decorrelateSignals([sig("high_equity", 1.0), sig("free_and_clear", 0.4)]);
    expect(out.find((s) => s.key === "high_equity")!.weight).toBe(1.0);
    expect(out.find((s) => s.key === "free_and_clear")!.weight).toBeLessThan(0.4);
  });

  it("discounts the weaker MLS failed-to-sell signals (expired/withdrawn/relisted overlap)", () => {
    const out = decorrelateSignals([
      sig("expired_listing", 0.8),
      sig("withdrawn_listing", 0.6),
      sig("relisted", 0.5),
    ]);
    expect(out.find((s) => s.key === "expired_listing")!.weight).toBe(0.8); // strongest kept full
    expect(out.find((s) => s.key === "withdrawn_listing")!.weight).toBeLessThan(0.6);
    expect(out.find((s) => s.key === "relisted")!.weight).toBeLessThan(0.5);
  });

  it("leaves a lone signal untouched", () => {
    const out = decorrelateSignals([sig("absentee_owner", 0.5)]);
    expect(out[0]!.weight).toBe(0.5);
  });

  it("leaves ungrouped signals untouched", () => {
    const out = decorrelateSignals([sig("pre_foreclosure", 1.0), sig("absentee_owner", 0.5), sig("out_of_state", 0.5)]);
    expect(out.find((s) => s.key === "pre_foreclosure")!.weight).toBe(1.0);
  });

  it("does not mutate the input", () => {
    const input = [sig("absentee_owner", 0.5), sig("out_of_state", 0.5)];
    decorrelateSignals(input);
    expect(input.find((s) => s.key === "out_of_state")!.weight).toBe(0.5);
  });
});
