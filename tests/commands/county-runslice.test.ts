import { describe, it, expect } from "vitest";
import { runSlice } from "../../src/commands/run-slice";
import { countyLoader } from "../../src/data/loaders";

describe("runSlice with the county loader (data-source-agnostic)", () => {
  it("scores county parcels end-to-end, with a county dataMode and no contacts", async () => {
    const loader = countyLoader({
      recorderFixtures: {
        "SMITH JOHN & JANE": [
          { type: "deed_of_trust", recordedDate: "2021-04-10" },
          { type: "notice_of_default", recordedDate: "2026-03-01" },
        ],
      },
    });
    const report = await runSlice({ loader, asOf: new Date("2026-06-20T00:00:00Z"), topN: 50 });

    expect(report.dataMode).toBe("county-washoe-sandbox");
    expect(report.counts.scanned).toBeGreaterThan(0);
    expect(report.counts.contacted).toBe(0); // county records carry no contact info
    expect(report.ranked.length).toBeGreaterThan(0);

    // The recorder NOD fired the time-staged foreclosure signal on county data.
    const smith = report.ranked.find((l) => l.address.line1.includes("Plumb"));
    expect(smith?.signals.some((s) => s.key === "foreclosure_stage")).toBe(true);
  });
});
