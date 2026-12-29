import { describe, it, expect, vi } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { WashoeCountySource } from "../../src/data/county";

describe("WashoeCountySource (sandbox)", () => {
  it("loads parsed properties from the committed sample", async () => {
    const src = new WashoeCountySource({ sandbox: true, highRiskZips: ["89509"] });
    const props = await src.loadProperties();
    expect(src.county).toBe("Washoe");
    expect(props.length).toBeGreaterThan(0);
    expect(props[0]!.propertyId).toBeTruthy();
    expect(props.every((p) => p.address.state === "NV")).toBe(true);
  });
});

describe("WashoeCountySource (live)", () => {
  it("fetches + unzips + parses the bulk export", async () => {
    const tsv = [
      "APN\tOwnerName\tSitusAddress\tSitusCity\tSitusState\tSitusZip\tMailAddress\tMailCity\tMailState\tMailZip\tAssessedValue\tLastSaleDate\tLastSalePrice",
      "010-020-30\tLIVE OWNER\t9 Live St\tReno\tNV\t89509\t9 Live St\tReno\tNV\t89509\t210000\t2018-01-01\t360000",
    ].join("\n");
    const zip = zipSync({ "GSA_QuickInfo.txt": strToU8(tsv) });
    const fetchImpl = vi.fn(async (_u: string) => ({ ok: true, arrayBuffer: async () => zip.buffer } as unknown as Response));
    const src = new WashoeCountySource({ sandbox: false, bulkUrl: "https://example/x.zip", fetchImpl: fetchImpl as unknown as typeof fetch });
    const props = await src.loadProperties();
    expect(props).toHaveLength(1);
    expect(props[0]!.propertyId).toBe("010-020-30");
  });
});
