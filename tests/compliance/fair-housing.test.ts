import { describe, it, expect } from "vitest";
import { assertNoProtectedClass, BANNED_TERMS } from "../../src/compliance/fair-housing";

describe("assertNoProtectedClass", () => {
  it("throws when any field contains protected-class / proxy language", () => {
    expect(() => assertNoProtectedClass("brief", "great for a Christian family")).toThrow(/protected/i);
  });
  it("identifies which field by label", () => {
    expect(() => assertNoProtectedClass("offer draft", "ok", "mentions disability")).toThrow(/offer draft/i);
  });
  it("passes clean property-based copy", () => {
    expect(() => assertNoProtectedClass("brief", "High equity, long tenure, absentee owner in a wildfire zone.")).not.toThrow();
  });
  it("exposes a non-empty banned-terms list", () => {
    expect(BANNED_TERMS.length).toBeGreaterThan(0);
  });
});
