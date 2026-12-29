import { describe, it, expect } from "vitest";
import { MlsClient } from "../../src/data/mls";
import type { MlsHistory } from "../../src/types/mls";

const fixture: MlsHistory = {
  propertyId: "p1",
  listings: [{ listingId: "L1", status: "expired", listDate: "2025-01-01", listPrice: 500000, statusDate: "2025-07-01" }],
};

describe("MlsClient (sandbox)", () => {
  it("returns an injected fixture history for a known property", async () => {
    const client = new MlsClient({ sandbox: true, histories: { p1: fixture } });
    const h = await client.getHistory("p1");
    expect(h.listings).toHaveLength(1);
    expect(h.listings[0]!.status).toBe("expired");
  });

  it("returns an empty history for an unknown property", async () => {
    const client = new MlsClient({ sandbox: true, histories: { p1: fixture } });
    const h = await client.getHistory("nope");
    expect(h).toEqual({ propertyId: "nope", listings: [] });
  });
});

describe("MlsClient (live scaffold)", () => {
  it("fails loudly instead of fabricating data when no live vendor is wired", async () => {
    const client = new MlsClient({ sandbox: false });
    await expect(client.getHistory("p1")).rejects.toThrow(/not configured/i);
  });
});
