import { describe, it, expect } from "vitest";
import { computeMovers } from "../../src/picks/movers";
import type { ScoredLeadRecord } from "../../src/db/runs";
import type { ScoredLead } from "../../src/types/lead";

function rec(id: string, t: number, c: number, signalKeys: string[], runId: string): ScoredLeadRecord {
  const lead: ScoredLead = {
    propertyId: id,
    address: { line1: `${id} St`, city: "Reno", state: "NV", zip: "89509" },
    owner: { names: ["Owner"], entityType: "person", absentee: false },
    property: {},
    signals: signalKeys.map((k) => ({ key: k, label: k, weight: 1, evidence: "e" })),
    scores: { traditional: t, creative: c },
    topSignals: signalKeys,
  };
  return { runId, propertyId: id, rank: 1, traditional: t, creative: c, topSignal: signalKeys[0], hasPhone: false, hasEmail: false, zip: "89509", lead };
}

describe("computeMovers", () => {
  it("flags a lead whose score rose and reports the delta", () => {
    const prior = [rec("a", 50, 10, ["high_equity"], "r1")];
    const latest = [rec("a", 80, 10, ["high_equity"], "r2")];
    const movers = computeMovers(latest, prior);
    expect(movers).toHaveLength(1);
    expect(movers[0]!.traditionalDelta).toBe(30);
    expect(movers[0]!.isNew).toBe(false);
  });

  it("flags a brand-new lead (absent from the prior run) as isNew", () => {
    const movers = computeMovers([rec("b", 70, 0, ["vacant"], "r2")], []);
    expect(movers[0]!.isNew).toBe(true);
    expect(movers[0]!.traditionalDelta).toBe(70);
  });

  it("surfaces signals that newly appeared", () => {
    const prior = [rec("a", 60, 0, ["high_equity"], "r1")];
    const latest = [rec("a", 90, 0, ["high_equity", "foreclosure_stage"], "r2")];
    expect(computeMovers(latest, prior)[0]!.newSignals).toEqual(["foreclosure_stage"]);
  });

  it("excludes leads that did not change", () => {
    const prior = [rec("a", 60, 20, ["high_equity"], "r1")];
    const latest = [rec("a", 60, 20, ["high_equity"], "r2")];
    expect(computeMovers(latest, prior)).toHaveLength(0);
  });

  it("sorts the biggest movers first", () => {
    const prior = [rec("a", 50, 0, [], "r1"), rec("b", 50, 0, [], "r1")];
    const latest = [rec("a", 55, 0, [], "r2"), rec("b", 90, 0, [], "r2")];
    expect(computeMovers(latest, prior).map((m) => m.propertyId)).toEqual(["b", "a"]);
  });
});
