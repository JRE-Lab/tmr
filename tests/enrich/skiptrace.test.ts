import { describe, it, expect } from "vitest";
import { enrichContact } from "../../src/enrich/skiptrace";
import type { RawSkipTrace } from "../../src/types/property";

function clientReturning(map: Record<string, RawSkipTrace>) {
  return { skipTrace: async ({ propertyId }: { propertyId: string }) => map[propertyId] ?? { phones: [], emails: [] } };
}

describe("enrichContact", () => {
  it("drops DNC-listed phones and flags that filtering occurred (TCPA)", async () => {
    const client = clientReturning({
      p: { phones: [{ number: "+17750000001", dnc: false }, { number: "+17750000002", dnc: true }], emails: ["x@e.com"] },
    });
    const c = await enrichContact(client, "p");
    expect(c.phones).toEqual(["+17750000001"]);
    expect(c.dncFiltered).toBe(true);
    expect(c.emails).toEqual(["x@e.com"]);
  });

  it("keeps all phones and reports no filtering when none are DNC-listed", async () => {
    const client = clientReturning({ p: { phones: [{ number: "+17750000001", dnc: false }], emails: [] } });
    const c = await enrichContact(client, "p");
    expect(c.phones).toHaveLength(1);
    expect(c.dncFiltered).toBe(false);
  });

  it("returns empty contact for a property with no skip-trace hit", async () => {
    const client = clientReturning({});
    const c = await enrichContact(client, "missing");
    expect(c.phones).toHaveLength(0);
    expect(c.emails).toHaveLength(0);
    expect(c.dncFiltered).toBe(false);
  });

  it("carries phone type through in phoneDetails", async () => {
    const client = clientReturning({ p: { phones: [{ number: "+17750000001", type: "mobile", dnc: false }], emails: [] } });
    const c = await enrichContact(client, "p");
    expect(c.phoneDetails?.[0]).toEqual({ number: "+17750000001", type: "mobile" });
  });
});
