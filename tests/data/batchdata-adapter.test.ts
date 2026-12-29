import { describe, it, expect } from "vitest";
import { adaptBatchDataProperty, adaptBatchDataSkipTrace } from "../../src/data/batchdata-adapter";
import { normalizeProperty } from "../../src/normalize/property";
import { estimateLoan } from "../../src/loan/estimate";
import {
  REAL_PROPERTY_RESPONSE,
  REAL_PROPERTY_FREE_AND_CLEAR,
  REAL_SKIPTRACE_RESPONSE,
  REAL_SKIPTRACE_NO_MATCH,
} from "../fixtures/batchdata-real-shape";

describe("adaptBatchDataProperty", () => {
  const r = adaptBatchDataProperty(REAL_PROPERTY_RESPONSE);

  it("maps id, address, and coordinates", () => {
    expect(r._id).toBe("BD-REAL-1");
    expect(r.address).toMatchObject({ street: "4820 Sierra Pine Dr", city: "Reno", state: "NV", zip: "89511" });
    expect(r.address.latitude).toBe(39.41);
    expect(r.address.longitude).toBe(-119.78);
  });

  it("extracts owner name from names[].full and mailing from owner.mailingAddress", () => {
    expect(r.owner?.fullName).toBe("Harold T Mercer");
    expect(r.owner?.names).toContain("Harold T Mercer");
    expect(r.owner?.mailingAddress?.zip).toBe("91101");
  });

  it("reads estimated value, year built (listing.yearBuilt), and last sale (deedHistory)", () => {
    expect(r.valuation?.estimatedValue).toBe(820_000);
    expect(r.building?.yearBuilt).toBe(1998);
    expect(r.sale?.lastSaleDate).toBe("2004-05-12");
    expect(r.sale?.lastSalePrice).toBe(410_000);
  });

  it("maps mortgageHistory and derives current balance from valuation.ltv", () => {
    expect(r.openLien?.mortgages).toHaveLength(1);
    const m = r.openLien!.mortgages![0]!;
    expect(m.loanType).toBe("Conventional");
    expect(m.interestRate).toBe(6.5);
    expect(m.loanAmount).toBe(600_000);
    // ltv 68% of 820,000 = 557,600 (current balance, since vendor omits per-mortgage balance)
    expect(m.currentEstimatedBalance).toBe(557_600);
    expect(r.openLien?.totalOpenLienBalance).toBe(557_600);
  });

  it("translates top-level camelCase flags into the quickLists object", () => {
    expect(r.quickLists?.absenteeOwner).toBe(true); // from absenteeOwnerOutOfState
    expect(r.quickLists?.outOfStateOwner).toBe(true);
    expect(r.quickLists?.ownerOccupied).toBe(false);
    expect(r.quickLists?.taxDelinquent).toBe(false); // from taxDefault
    expect(r.quickLists?.freeAndClear).toBe(false);
  });

  it("round-trips through normalize + estimateLoan to a sane equity matching the vendor", () => {
    const norm = normalizeProperty(r, { highRiskZips: ["89511"] });
    const { loan, equityPercent } = estimateLoan(norm);
    expect(loan.hasOpenLien).toBe(true);
    expect(loan.balance).toBe(557_600);
    expect(equityPercent).toBe(32); // matches valuation.equityPercent
  });

  it("handles a free-and-clear property (no mortgages, 100% equity)", () => {
    const fc = adaptBatchDataProperty(REAL_PROPERTY_FREE_AND_CLEAR);
    expect(fc.openLien?.mortgages).toHaveLength(0);
    expect(fc.openLien?.totalOpenLienBalance).toBe(0);
    const { equityPercent } = estimateLoan(normalizeProperty(fc, { highRiskZips: [] }));
    expect(equityPercent).toBe(100);
  });

  it("tolerates missing optional fields without throwing", () => {
    const sparse = adaptBatchDataProperty({ _id: "x", address: { street: "1 St", city: "Reno", state: "NV", zip: "89509" } });
    expect(sparse._id).toBe("x");
    expect(sparse.owner?.names ?? []).toEqual([]);
    expect(sparse.openLien?.mortgages).toEqual([]);
  });
});

describe("adaptBatchDataSkipTrace", () => {
  it("maps phones (with type normalized) and emails from results.persons[0]", () => {
    const s = adaptBatchDataSkipTrace(REAL_SKIPTRACE_RESPONSE);
    expect(s.phones).toHaveLength(2);
    expect(s.phones[0]).toMatchObject({ number: "+17755550101", type: "mobile" });
    expect(s.phones[1]!.type).toBe("landline");
    expect(s.emails).toEqual(["h.mercer@example.com"]);
  });

  it("flags a TCPA-restricted phone as DNC (defense in depth)", () => {
    const s = adaptBatchDataSkipTrace(REAL_SKIPTRACE_RESPONSE);
    expect(s.phones[0]!.dnc).toBe(false);
    expect(s.phones[1]!.dnc).toBe(true); // tcpa: true
  });

  it("returns empty contact on a no-match response", () => {
    const s = adaptBatchDataSkipTrace(REAL_SKIPTRACE_NO_MATCH);
    expect(s.phones).toHaveLength(0);
    expect(s.emails).toHaveLength(0);
  });
});
