import { describe, it, expect } from "vitest";
import { classifyTraditional, classifyCreative, quadrant, TRADITIONAL_BANDS, CREATIVE_LEVELS, QUADRANTS } from "../../src/scoring/interpret";

describe("classifyTraditional", () => {
  it("buckets scores into hot / warm / cold at 70 and 40", () => {
    expect(classifyTraditional(85).key).toBe("hot");
    expect(classifyTraditional(70).key).toBe("hot");
    expect(classifyTraditional(69).key).toBe("warm");
    expect(classifyTraditional(40).key).toBe("warm");
    expect(classifyTraditional(39).key).toBe("cold");
    expect(classifyTraditional(0).key).toBe("cold");
  });
});

describe("classifyCreative", () => {
  it("buckets into golden / fits / retail at 80 and 50", () => {
    expect(classifyCreative(80).key).toBe("golden");
    expect(classifyCreative(50).key).toBe("fits");
    expect(classifyCreative(49).key).toBe("retail");
    expect(classifyCreative(0).key).toBe("retail");
  });
});

describe("quadrant", () => {
  it("places a lead in one of the four quadrants at the 50 midpoint", () => {
    expect(quadrant(20, 80)).toBe("golden_handcuffs");
    expect(quadrant(80, 10)).toBe("distress_retail");
    expect(quadrant(80, 80)).toBe("hot_both");
    expect(quadrant(10, 10)).toBe("cold");
    expect(quadrant(50, 50)).toBe("hot_both"); // boundary counts as high
  });
  it("every quadrant key has guide metadata", () => {
    for (const k of ["golden_handcuffs", "hot_both", "distress_retail", "cold"] as const) {
      expect(QUADRANTS[k]?.label).toBeTruthy();
    }
  });
});

describe("guide data is the single source", () => {
  it("exposes ordered bands and levels for the UI to render", () => {
    expect(TRADITIONAL_BANDS.map((b) => b.key)).toEqual(["hot", "warm", "cold"]);
    expect(CREATIVE_LEVELS.map((l) => l.key)).toEqual(["golden", "fits", "retail"]);
  });
});
