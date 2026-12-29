// src/config/farm.ts
// Typed farm config loader. Validates config/farm.json with Zod and detects the
// shipped placeholder so a live run can refuse to scan the wrong ZIPs.

import { readFile } from "node:fs/promises";
import { z } from "zod";

export const FarmSchema = z
  .object({
    name: z.string(),
    state_scope: z.array(z.string()).default([]),
    zips: z.array(z.string()).min(1, "farm.zips must list at least one ZIP"),
    highRiskZips: z.array(z.string()).default([]),
    center: z.object({ lat: z.number(), lng: z.number() }).optional(),
    radiusMiles: z.number().optional(),
  })
  .passthrough();

export type Farm = z.infer<typeof FarmSchema>;

const PLACEHOLDER_NAME = "PARTNER_FARM_PLACEHOLDER";
const PLACEHOLDER_ZIPS = ["89509", "89511", "89519"];

/** True if the farm is still the shipped Reno placeholder (name or exact ZIP set). */
export function isPlaceholderFarm(farm: Farm): boolean {
  if (farm.name === PLACEHOLDER_NAME) return true;
  const a = [...farm.zips].sort();
  const b = [...PLACEHOLDER_ZIPS].sort();
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export async function loadFarm(path = "config/farm.json"): Promise<Farm> {
  const raw = JSON.parse(await readFile(path, "utf8"));
  return FarmSchema.parse(raw);
}
