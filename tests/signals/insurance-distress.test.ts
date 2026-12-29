import { describe, it, expect } from "vitest";
import { insuranceDistressSignal } from "../../src/signals/insurance-distress";

describe("insuranceDistressSignal", () => {
  it("fires when high wildfire risk AND a mortgage is present", () => {
    const s = insuranceDistressSignal({
      wildfireRiskScore: 82, hasMortgage: true,
    });
    expect(s).not.toBeNull();
    expect(s!.key).toBe("insurance_distress");
    expect(s!.weight).toBeGreaterThan(0);
    expect(s!.evidence).toMatch(/wildfire/i);
  });
  it("does not fire without a mortgage (no lender coverage requirement)", () => {
    expect(insuranceDistressSignal({ wildfireRiskScore: 82, hasMortgage: false })).toBeNull();
  });
  it("does not fire on low wildfire risk", () => {
    expect(insuranceDistressSignal({ wildfireRiskScore: 10, hasMortgage: true })).toBeNull();
  });
  it("returns null when risk is unknown (never guess)", () => {
    expect(insuranceDistressSignal({ wildfireRiskScore: undefined, hasMortgage: true })).toBeNull();
  });
});
