import { describe, it, expect } from "vitest";
import { FarmSchema, isPlaceholderFarm, type Farm } from "../../src/config/farm";

const realFarm: Farm = { name: "Caughlin Ranch Farm", state_scope: ["NV"], zips: ["89519", "89523"], highRiskZips: ["89519"] };
const placeholder: Farm = { name: "PARTNER_FARM_PLACEHOLDER", state_scope: ["NV", "CA"], zips: ["89509", "89511", "89519"], highRiskZips: ["89511"] };

describe("FarmSchema", () => {
  it("parses a valid farm and defaults optional arrays", () => {
    const f = FarmSchema.parse({ name: "X", zips: ["89509"] });
    expect(f.state_scope).toEqual([]);
    expect(f.highRiskZips).toEqual([]);
  });
  it("rejects a farm with no zips", () => {
    expect(() => FarmSchema.parse({ name: "X", zips: [] })).toThrow();
  });
});

describe("isPlaceholderFarm", () => {
  it("flags the placeholder name", () => {
    expect(isPlaceholderFarm(placeholder)).toBe(true);
  });
  it("flags the placeholder ZIP set even under a different name", () => {
    expect(isPlaceholderFarm({ ...placeholder, name: "Renamed" })).toBe(true);
  });
  it("passes a real farm", () => {
    expect(isPlaceholderFarm(realFarm)).toBe(false);
  });
});
