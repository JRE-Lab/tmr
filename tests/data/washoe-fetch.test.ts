import { describe, it, expect, vi } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { unzipQuickInfo, fetchWashoeBulk } from "../../src/data/washoe-fetch";

const TSV = [
  "APN\tOwnerName\tSitusAddress\tSitusCity\tSitusState\tSitusZip\tMailAddress\tMailCity\tMailState\tMailZip\tAssessedValue\tLastSaleDate\tLastSalePrice",
  "001-234-56\tSMITH JOHN\t123 Plumb Ln\tReno\tNV\t89509\t123 Plumb Ln\tReno\tNV\t89509\t175000\t2015-06-01\t300000",
].join("\n");

function makeZip(files: Record<string, string>): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, text] of Object.entries(files)) entries[name] = strToU8(text);
  return zipSync(entries);
}

describe("unzipQuickInfo", () => {
  it("extracts the largest text member from a multi-file zip", () => {
    const zip = makeZip({ "readme.txt": "hi", "GSA_QuickInfo.txt": TSV, "Sales_dtl.txt": "a\tb\n1\t2" });
    const { name, tsv } = unzipQuickInfo(zip);
    expect(name).toBe("GSA_QuickInfo.txt");
    expect(tsv).toContain("001-234-56");
  });

  it("throws a clear error on an empty zip", () => {
    expect(() => unzipQuickInfo(makeZip({}))).toThrow(/no .*member|empty/i);
  });
});

describe("fetchWashoeBulk", () => {
  it("fetches the zip, unzips, and parses to NormalizedProperty", async () => {
    const zip = makeZip({ "GSA_QuickInfo.txt": TSV });
    const fetchImpl = vi.fn(async (_u: string) => ({ ok: true, arrayBuffer: async () => zip.buffer } as unknown as Response));
    const props = await fetchWashoeBulk({ url: "https://example/GSA_QuickInfo.zip", fetchImpl: fetchImpl as unknown as typeof fetch, highRiskZips: ["89509"] });
    expect(props).toHaveLength(1);
    expect(props[0]!.propertyId).toBe("001-234-56");
    expect(props[0]!.estimatedValue).toBe(500_000);
    expect(props[0]!.wildfireRiskScore).toBe(80);
  });

  it("throws on a non-OK response (no silent empty result)", async () => {
    const fetchImpl = vi.fn(async (_u: string) => ({ ok: false, status: 404, statusText: "Not Found" } as unknown as Response));
    await expect(fetchWashoeBulk({ url: "https://example/x.zip", fetchImpl: fetchImpl as unknown as typeof fetch })).rejects.toThrow(/404|fetch/i);
  });
});
