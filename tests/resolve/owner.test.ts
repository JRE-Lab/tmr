import { describe, it, expect } from "vitest";
import { resolveOwner } from "../../src/resolve/owner";
import type { NormalizedProperty } from "../../src/types/property";

function prop(over: Partial<NormalizedProperty>): NormalizedProperty {
  return {
    propertyId: "p",
    address: { line1: "1 St", city: "Reno", state: "NV", zip: "89509" },
    owner: { rawNames: ["John Smith"] },
    liens: [],
    flags: {},
    ...over,
  };
}

describe("resolveOwner", () => {
  it("classifies an individual as a person", () => {
    expect(resolveOwner(prop({})).entityType).toBe("person");
  });

  it("classifies an LLC / business entity", () => {
    expect(resolveOwner(prop({ owner: { rawNames: ["Sierra Vista Holdings LLC"] } })).entityType).toBe("llc");
  });

  it("classifies a trust", () => {
    expect(resolveOwner(prop({ owner: { rawNames: ["The Robert Klein Living Trust"] } })).entityType).toBe("trust");
  });

  it("returns unknown when no names are present", () => {
    expect(resolveOwner(prop({ owner: { rawNames: [] } })).entityType).toBe("unknown");
  });

  it("marks absentee when the mailing zip differs from the property zip", () => {
    const r = resolveOwner(prop({ owner: { rawNames: ["John Smith"], mailing: { zip: "91101" } } }));
    expect(r.absentee).toBe(true);
    expect(r.mailingZip).toBe("91101");
  });

  it("marks absentee from the vendor absentee flag even when mailing is missing", () => {
    expect(resolveOwner(prop({ flags: { absenteeOwner: true } })).absentee).toBe(true);
  });

  it("is not absentee for an owner-occupant whose mailing zip matches", () => {
    const r = resolveOwner(prop({ owner: { rawNames: ["John Smith"], mailing: { zip: "89509" } }, flags: { ownerOccupied: true } }));
    expect(r.absentee).toBe(false);
  });
});
