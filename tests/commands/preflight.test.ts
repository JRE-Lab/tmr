import { describe, it, expect } from "vitest";
import { preflightChecks, hasBlockers, type PreflightContext } from "../../src/commands/preflight";
import type { Farm } from "../../src/config/farm";

const realFarm: Farm = { name: "Caughlin Ranch", state_scope: ["NV"], zips: ["89519"], highRiskZips: ["89519"] };
const placeholder: Farm = { name: "PARTNER_FARM_PLACEHOLDER", state_scope: ["NV"], zips: ["89509", "89511", "89519"], highRiskZips: ["89511"] };

const ctx = (over: Partial<PreflightContext>): PreflightContext => ({
  sandbox: true,
  hasBatchKey: false,
  hasAnthropicKey: false,
  hasDatabaseUrl: false,
  farm: realFarm,
  isPlaceholder: false,
  ...over,
});

describe("preflightChecks", () => {
  it("sandbox run with no keys has no blockers", () => {
    expect(hasBlockers(preflightChecks(ctx({ sandbox: true })))).toBe(false);
  });

  it("live run without a BatchData key is blocked", () => {
    const checks = preflightChecks(ctx({ sandbox: false, hasBatchKey: false }));
    expect(hasBlockers(checks)).toBe(true);
    expect(checks.some((c) => c.level === "error" && /BATCHDATA_API_KEY/.test(c.message))).toBe(true);
  });

  it("live run on the placeholder farm is blocked", () => {
    const checks = preflightChecks(ctx({ sandbox: false, hasBatchKey: true, farm: placeholder, isPlaceholder: true }));
    expect(hasBlockers(checks)).toBe(true);
    expect(checks.some((c) => c.level === "error" && /placeholder/i.test(c.message))).toBe(true);
  });

  it("live run with a real farm + key has no blockers (but warns about the wildfire proxy and offline LLM)", () => {
    const checks = preflightChecks(ctx({ sandbox: false, hasBatchKey: true, farm: realFarm, isPlaceholder: false }));
    expect(hasBlockers(checks)).toBe(false);
    expect(checks.some((c) => c.level === "warn" && /wildfire|proxy/i.test(c.message))).toBe(true);
    expect(checks.some((c) => c.level === "warn" && /ANTHROPIC/i.test(c.message))).toBe(true);
  });

  it("always confirms Search Sessions + TCPA filtering are on", () => {
    expect(preflightChecks(ctx({})).some((c) => /TCPA|Search Session/i.test(c.message))).toBe(true);
  });
});
