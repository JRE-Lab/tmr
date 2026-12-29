import { describe, it, expect } from "vitest";
import { parseWashoeQuickInfo } from "../../src/data/washoe-parse";

// Synthetic sample in the documented GSA_QuickInfo tab-delimited shape.
// (Header names are mapped case-insensitively; verify against the real file.)
const TSV = [
  "APN\tOwnerName\tSitusAddress\tSitusCity\tSitusState\tSitusZip\tMailAddress\tMailCity\tMailState\tMailZip\tAssessedValue\tLastSaleDate\tLastSalePrice",
  "001-234-56\tSMITH JOHN\t123 Plumb Ln\tReno\tNV\t89509\t123 Plumb Ln\tReno\tNV\t89509\t175000\t2015-06-01\t300000",
  "002-345-67\tACME HOLDINGS LLC\t456 Vista Blvd\tSparks\tNV\t89434\tPO Box 9\tAustin\tTX\t78701\t245000\t\t",
].join("\n");

describe("parseWashoeQuickInfo", () => {
  it("maps assessor rows to NormalizedProperty (Nevada assessed/0.35 market value)", () => {
    const out = parseWashoeQuickInfo(TSV, { highRiskZips: ["89509"] });
    expect(out).toHaveLength(2);
    const a = out[0]!;
    expect(a.propertyId).toBe("001-234-56");
    expect(a.address.city).toBe("Reno");
    expect(a.owner.rawNames).toContain("SMITH JOHN");
    expect(a.estimatedValue).toBe(500_000); // 175k / 0.35
    expect(a.assessedValue).toBe(175_000);
    expect(a.lastSalePrice).toBe(300_000);
    expect(a.wildfireRiskScore).toBe(80); // 89509 is in highRiskZips
  });

  it("derives absentee + out-of-state from a mailing address that differs from the situs", () => {
    const out = parseWashoeQuickInfo(TSV, { highRiskZips: ["89509"] });
    const llc = out[1]!;
    expect(llc.flags.absenteeOwner).toBe(true);
    expect(llc.flags.outOfStateOwner).toBe(true);
    expect(llc.owner.mailing?.state).toBe("TX");
    expect(llc.estimatedValue).toBe(700_000); // 245k / 0.35
    expect(llc.wildfireRiskScore).toBe(15); // 89434 not high-risk
  });

  it("tolerates blank/garbage rows and missing optional fields without throwing", () => {
    const messy = TSV + "\n\n   \n003-000-00\tDOE JANE\t9 X St\tReno\tNV\t89512\t9 X St\tReno\tNV\t89512\t\t\t";
    const out = parseWashoeQuickInfo(messy);
    expect(out.length).toBe(3);
    const noVal = out[2]!;
    expect(noVal.estimatedValue).toBeUndefined(); // no assessed value -> don't guess
    expect(noVal.flags.absenteeOwner).toBeFalsy();
  });
});
