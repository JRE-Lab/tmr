// src/db/repo.ts
// Persistence behind a single interface. `InMemoryRepository` backs tests and
// the sandbox slice (no database needed). `PgRepository` is the real Drizzle/
// Postgres implementation, selected by `createRepo()` when DATABASE_URL is set.

import { eq } from "drizzle-orm";
import type { NormalizedProperty } from "../types/property";
import { properties } from "./schema";

export interface PropertyRepo {
  upsertProperties(props: NormalizedProperty[]): Promise<void>;
  getProperty(id: string): Promise<NormalizedProperty | undefined>;
  allProperties(): Promise<NormalizedProperty[]>;
  count(): Promise<number>;
}

export class InMemoryRepository implements PropertyRepo {
  private store = new Map<string, NormalizedProperty>();

  async upsertProperties(props: NormalizedProperty[]): Promise<void> {
    for (const p of props) this.store.set(p.propertyId, p);
  }
  async getProperty(id: string): Promise<NormalizedProperty | undefined> {
    return this.store.get(id);
  }
  async allProperties(): Promise<NormalizedProperty[]> {
    return [...this.store.values()];
  }
  async count(): Promise<number> {
    return this.store.size;
  }
}

type DrizzleDb = {
  insert: (table: typeof properties) => any;
  select: (cols?: any) => any;
};

export class PgRepository implements PropertyRepo {
  constructor(private db: DrizzleDb) {}

  async upsertProperties(props: NormalizedProperty[]): Promise<void> {
    if (props.length === 0) return;
    const rows = props.map((p) => ({
      propertyId: p.propertyId,
      zip: p.address.zip,
      city: p.address.city,
      state: p.address.state,
      estimatedValue: p.estimatedValue ?? null,
      data: p,
    }));
    await this.db
      .insert(properties)
      .values(rows)
      .onConflictDoUpdate({
        target: properties.propertyId,
        set: {
          zip: properties.zip,
          data: properties.data,
          estimatedValue: properties.estimatedValue,
          updatedAt: new Date(),
        },
      });
  }

  async getProperty(id: string): Promise<NormalizedProperty | undefined> {
    const rows = await this.db.select().from(properties).where(eq(properties.propertyId, id));
    return rows[0]?.data;
  }

  async allProperties(): Promise<NormalizedProperty[]> {
    const rows = await this.db.select().from(properties);
    return rows.map((r: any) => r.data);
  }

  async count(): Promise<number> {
    const rows = await this.db.select().from(properties);
    return rows.length;
  }
}

/**
 * Repo factory. With DATABASE_URL set, connects Postgres via postgres-js and
 * returns a PgRepository; otherwise returns an InMemoryRepository so tests and
 * the sandbox slice run with no database. Postgres deps are imported lazily so
 * the in-memory path never requires a live connection.
 */
export async function createRepo(databaseUrl?: string): Promise<PropertyRepo> {
  if (!databaseUrl) return new InMemoryRepository();
  const [{ drizzle }, postgresMod] = await Promise.all([
    import("drizzle-orm/postgres-js"),
    import("postgres"),
  ]);
  const postgres = postgresMod.default;
  const sql = postgres(databaseUrl);
  const db = drizzle(sql, { schema: { properties } });
  return new PgRepository(db as unknown as DrizzleDb);
}
