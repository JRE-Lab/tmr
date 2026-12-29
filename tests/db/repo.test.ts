import { describe, it, expect } from "vitest";
import { InMemoryRepository } from "../../src/db/repo";
import type { NormalizedProperty } from "../../src/types/property";

const mk = (id: string, zip = "89509"): NormalizedProperty => ({
  propertyId: id,
  address: { line1: `${id} St`, city: "Reno", state: "NV", zip },
  owner: { rawNames: ["Owner"] },
  estimatedValue: 500_000,
  liens: [],
  flags: {},
});

describe("InMemoryRepository", () => {
  it("upserts and retrieves a property by id", async () => {
    const repo = new InMemoryRepository();
    await repo.upsertProperties([mk("a"), mk("b")]);
    expect((await repo.getProperty("a"))?.propertyId).toBe("a");
    expect(await repo.count()).toBe(2);
  });

  it("overwrites on upsert rather than duplicating", async () => {
    const repo = new InMemoryRepository();
    await repo.upsertProperties([mk("a", "89509")]);
    await repo.upsertProperties([mk("a", "89511")]);
    expect(await repo.count()).toBe(1);
    expect((await repo.getProperty("a"))?.address.zip).toBe("89511");
  });

  it("returns all stored properties", async () => {
    const repo = new InMemoryRepository();
    await repo.upsertProperties([mk("a"), mk("b"), mk("c")]);
    const all = await repo.allProperties();
    expect(all.map((p) => p.propertyId).sort()).toEqual(["a", "b", "c"]);
  });

  it("returns undefined for a missing id", async () => {
    const repo = new InMemoryRepository();
    expect(await repo.getProperty("nope")).toBeUndefined();
  });
});
