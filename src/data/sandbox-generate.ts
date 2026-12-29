// src/data/sandbox-generate.ts
// Procedurally generates a realistic-looking farm across the Reno + 100-mile
// region (Reno, Sparks, Spanish Springs, Carson City, Fernley, Fallon,
// Gardnerville, Dayton, Truckee, Incline…) so the sandbox demo looks like a real
// run with properties spread across the actual bi-state area. Fully
// DETERMINISTIC (seeded) so every boot/test produces the same set. Replaced by
// live BatchData results (center + radius) when BATCHDATA_SANDBOX=false.

import type { RawProperty, RawSkipTrace, RawQuickLists } from "../types/property";

interface Place {
  city: string;
  state: string;
  zips: string[];
  lat: number;
  lng: number;
  weight: number; // rough share of the farm
}

// All within ~100 miles of Reno (39.53, -119.81).
const PLACES: Place[] = [
  { city: "Reno", state: "NV", zips: ["89509", "89511", "89519", "89523", "89502", "89512"], lat: 39.529, lng: -119.813, weight: 34 },
  { city: "Sparks", state: "NV", zips: ["89431", "89434", "89436"], lat: 39.541, lng: -119.747, weight: 20 },
  { city: "Spanish Springs", state: "NV", zips: ["89441", "89436"], lat: 39.657, lng: -119.704, weight: 11 },
  { city: "Sun Valley", state: "NV", zips: ["89433"], lat: 39.6, lng: -119.776, weight: 5 },
  { city: "Carson City", state: "NV", zips: ["89701", "89703", "89706"], lat: 39.164, lng: -119.766, weight: 9 },
  { city: "Fernley", state: "NV", zips: ["89408"], lat: 39.608, lng: -119.252, weight: 4 },
  { city: "Fallon", state: "NV", zips: ["89406"], lat: 39.474, lng: -118.777, weight: 3 },
  { city: "Gardnerville", state: "NV", zips: ["89410", "89460"], lat: 38.941, lng: -119.749, weight: 4 },
  { city: "Dayton", state: "NV", zips: ["89403"], lat: 39.237, lng: -119.592, weight: 3 },
  { city: "Truckee", state: "CA", zips: ["96161"], lat: 39.328, lng: -120.183, weight: 5 },
  { city: "Incline Village", state: "NV", zips: ["89451"], lat: 39.25, lng: -119.948, weight: 2 },
];

// zip -> centroid, for filling in coordinates on the hand-crafted hero fixtures.
const ZIP_CENTROID: Record<string, { lat: number; lng: number }> = {};
for (const p of PLACES) for (const z of p.zips) if (!ZIP_CENTROID[z]) ZIP_CENTROID[z] = { lat: p.lat, lng: p.lng };
const DEFAULT_CENTROID = { lat: 39.49, lng: -119.81 };

const STREETS = ["Sierra Pine", "Plumas", "Mayberry", "Caughlin", "Lakeside", "Skyline", "Ridgecrest", "Vista", "Manzanita", "Foothill", "Juniper", "Sage Hen", "Pinion", "Thunderbird", "Wolf Run", "Steamboat", "Arrowcreek", "Galena", "Mount Rose", "Zolezzi", "Hidden Valley", "Quail Run", "Lakeridge", "Stonegate", "Pyramid", "La Posada", "Sparkman", "Wingfield", "Disc", "Eagle Canyon"];
const SUFFIX = ["St", "Dr", "Ave", "Ct", "Way", "Ln", "Blvd", "Pl", "Cir"];
const FIRST = ["John", "Mary", "Robert", "Patricia", "James", "Jennifer", "Michael", "Linda", "David", "Susan", "Daniel", "Karen", "Carlos", "Maria", "Wei", "Aisha", "Tom", "Nancy", "Frank", "Grace", "Sofia", "Walter", "Greg", "Helen"];
const LAST = ["Smith", "Johnson", "Garcia", "Nguyen", "Patel", "Kim", "Brown", "Davis", "Martinez", "Lee", "Walker", "Reed", "Park", "Cole", "Foss", "Pierce", "Delgado", "Webb", "Klein", "Ramirez", "Mercer", "Brooks", "Sato", "Holt"];
const LOAN_TYPES = ["Conventional", "Conventional", "Conventional", "FHA", "VA"];
const OOS_ZIPS = ["90210", "85251", "95814", "78701", "97205", "94105"];

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
const pad2 = (n: number) => String(n).padStart(2, "0");

function jitter(lat: number, lng: number, seed: number): { lat: number; lng: number } {
  const r = mulberry32(seed);
  return { lat: round(lat + (r() - 0.5) * 0.045, 5), lng: round(lng + (r() - 0.5) * 0.055, 5) };
}

/** Deterministic coordinate for a ZIP (used to fill in the hand-crafted heroes). */
export function geoForZip(zip: string, jitterSeed: number): { lat: number; lng: number } {
  const c = ZIP_CENTROID[zip] ?? DEFAULT_CENTROID;
  return jitter(c.lat, c.lng, jitterSeed);
}

/** Ensure a property has lat/lng (used for the hand-crafted hero fixtures). */
export function withGeoIfMissing(p: RawProperty): RawProperty {
  if (p.address.latitude !== undefined && p.address.longitude !== undefined) return p;
  const g = geoForZip(p.address.zip, hashStr(p._id));
  return { ...p, address: { ...p.address, latitude: g.lat, longitude: g.lng } };
}

const TOTAL_WEIGHT = PLACES.reduce((s, p) => s + p.weight, 0);
function pickPlace(rnd: () => number): Place {
  let r = rnd() * TOTAL_WEIGHT;
  for (const p of PLACES) {
    r -= p.weight;
    if (r <= 0) return p;
  }
  return PLACES[0]!;
}

export function generateSandboxProperties(n: number, seed = 1337): {
  properties: RawProperty[];
  skiptrace: Record<string, RawSkipTrace>;
} {
  const rnd = mulberry32(seed);
  const pick = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)]!;
  const between = (lo: number, hi: number) => lo + rnd() * (hi - lo);

  const properties: RawProperty[] = [];
  const skiptrace: Record<string, RawSkipTrace> = {};

  for (let i = 0; i < n; i++) {
    const id = `g-${i + 1}`;
    const place = pickPlace(rnd);
    const zip = pick(place.zips);
    const g = jitter(place.lat, place.lng, hashStr(id));
    const value = Math.round(between(330_000, 1_250_000) / 1000) * 1000;
    const yearBuilt = Math.floor(between(1962, 2021));
    const saleYear = Math.floor(between(1998, 2024));
    const freeAndClear = rnd() < 0.18;
    const rate = rnd() < 0.25 ? round(between(2.5, 4.4), 2) : round(between(4.6, 7.8), 2);
    const ltv = freeAndClear ? 0 : between(0.15, 0.9);
    const balance = Math.round((value * ltv) / 1000) * 1000;
    const absentee = rnd() < 0.35;
    const mailingZip = absentee ? pick(OOS_ZIPS) : zip;
    const fullName = `${pick(FIRST)} ${pick(LAST)}`;

    const flags: RawQuickLists = {};
    if (absentee) flags.absenteeOwner = true;
    if (absentee && rnd() < 0.6) flags.outOfStateOwner = true;
    if (rnd() < 0.06) flags.preforeclosure = true;
    if (rnd() < 0.08) flags.taxDelinquent = true;
    if (rnd() < 0.05) flags.vacant = true;
    if (freeAndClear) {
      flags.freeAndClear = true;
      flags.highEquity = true;
    } else if (ltv < 0.35) {
      flags.highEquity = true;
    }

    properties.push({
      _id: id,
      address: {
        street: `${Math.floor(between(100, 9900))} ${pick(STREETS)} ${pick(SUFFIX)}`,
        city: place.city,
        state: place.state,
        zip,
        latitude: g.lat,
        longitude: g.lng,
      },
      owner: {
        fullName,
        names: [fullName],
        mailingAddress: absentee ? { city: "Out of area", state: "CA", zip: mailingZip } : { city: place.city, state: place.state, zip },
      },
      valuation: { estimatedValue: value },
      assessment: { assessedValue: Math.round(value * 0.35) },
      building: { yearBuilt },
      sale: {
        lastSaleDate: `${saleYear}-${pad2(1 + Math.floor(rnd() * 12))}-15`,
        lastSalePrice: Math.round((value * between(0.4, 0.95)) / 1000) * 1000,
      },
      openLien: freeAndClear
        ? { totalOpenLienBalance: 0, mortgages: [] }
        : {
            totalOpenLienBalance: balance,
            mortgages: [
              {
                loanType: pick(LOAN_TYPES),
                interestRate: rate,
                loanAmount: Math.round((balance * 1.05) / 1000) * 1000,
                currentEstimatedBalance: balance,
                recordingDate: `${saleYear}-01-10`,
              },
            ],
          },
      quickLists: flags,
    });

    if (rnd() < 0.65) {
      skiptrace[id] = {
        phones: [{ number: `+1775555${String(1000 + i).slice(-4)}`, type: "mobile", dnc: rnd() < 0.1 }],
        emails: rnd() < 0.5 ? [`owner${i}@example.com`] : [],
      };
    }
  }

  return { properties, skiptrace };
}

/** All ZIPs the generator spans — the sandbox farm must list these or they get filtered. */
export const REGION_ZIPS: string[] = [...new Set(PLACES.flatMap((p) => p.zips))];
