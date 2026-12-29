// src/data/sandbox-fixtures.ts
// Synthetic but realistic Reno farm used for all sandbox development and the
// first full run. Engineered to exercise every signal and produce a compelling
// spread: insurance-distress (high-risk zip + mortgage), golden-handcuffs
// creative (low locked-in rate), classic distress (pre-foreclosure, tax,
// vacant), an LLC, a trust, and a retail control. Replace with real BatchData
// fixtures captured from the partner farm before the live run.
//
// Farm zips: 89509, 89511, 89519. High wildfire-risk proxy zips: 89511.
// Phone numbers use the reserved 555 exchange so they are obviously non-dialable.

import type { RawProperty, RawSkipTrace } from "../types/property";
import { generateSandboxProperties, withGeoIfMissing } from "./sandbox-generate";

// Hand-crafted "hero" leads — each exercises a specific signal (insurance-distress,
// golden-handcuffs, pre-foreclosure, estate, LLC, trust, retail control…).
const HERO_PROPERTIES: RawProperty[] = [
  {
    _id: "p-ins-1",
    address: { street: "4820 Sierra Pine Dr", city: "Reno", state: "NV", zip: "89511" },
    owner: { fullName: "Harold T. Mercer", names: ["Harold T. Mercer"], mailingAddress: { city: "Pasadena", state: "CA", zip: "91101" } },
    valuation: { estimatedValue: 820_000 },
    assessment: { assessedValue: 287_000 },
    building: { yearBuilt: 1998 },
    sale: { lastSaleDate: "2004-05-12", lastSalePrice: 410_000 },
    openLien: { totalOpenLienBalance: 560_000, mortgages: [{ loanType: "Conventional", interestRate: 6.5, loanAmount: 600_000, currentEstimatedBalance: 560_000, recordingDate: "2018-07-01" }] },
    quickLists: { absenteeOwner: true, outOfStateOwner: true },
    comps: [
      { address: "4795 Sierra Pine Dr", soldPrice: 805_000, soldDate: "2026-02-10" },
      { address: "4910 Timber Ridge Ct", soldPrice: 845_000, soldDate: "2025-11-22" },
    ],
  },
  {
    _id: "p-creative-1",
    address: { street: "201 Westfield Ave", city: "Reno", state: "NV", zip: "89519" },
    owner: { fullName: "Daniel & Rebecca Foss", names: ["Daniel Foss", "Rebecca Foss"], mailingAddress: { street: "201 Westfield Ave", city: "Reno", state: "NV", zip: "89519" } },
    valuation: { estimatedValue: 640_000 },
    assessment: { assessedValue: 224_000 },
    building: { yearBuilt: 1995 },
    sale: { lastSaleDate: "2020-08-15", lastSalePrice: 520_000 },
    openLien: { totalOpenLienBalance: 540_000, mortgages: [{ loanType: "Conventional", interestRate: 2.9, loanAmount: 555_000, currentEstimatedBalance: 540_000, recordingDate: "2020-08-15" }] },
    quickLists: { ownerOccupied: true },
    comps: [
      { address: "188 Westfield Ave", soldPrice: 655_000, soldDate: "2026-01-30" },
      { address: "240 Plumas St", soldPrice: 620_000, soldDate: "2025-12-05" },
    ],
  },
  {
    _id: "p-fc-1",
    address: { street: "1144 Monroe St", city: "Reno", state: "NV", zip: "89509" },
    owner: { fullName: "Patricia Nguyen", names: ["Patricia Nguyen"], mailingAddress: { city: "Scottsdale", state: "AZ", zip: "85251" } },
    valuation: { estimatedValue: 560_000 },
    assessment: { assessedValue: 196_000 },
    building: { yearBuilt: 1979 },
    sale: { lastSaleDate: "2001-06-20", lastSalePrice: 185_000 },
    openLien: { totalOpenLienBalance: 0, mortgages: [] },
    quickLists: { absenteeOwner: true, outOfStateOwner: true, freeAndClear: true, highEquity: true },
  },
  {
    _id: "p-pf-1",
    address: { street: "775 Marsh Ave", city: "Reno", state: "NV", zip: "89509" },
    owner: { fullName: "Marcus Webb", names: ["Marcus Webb"], mailingAddress: { street: "775 Marsh Ave", city: "Reno", state: "NV", zip: "89509" } },
    valuation: { estimatedValue: 480_000 },
    assessment: { assessedValue: 168_000 },
    building: { yearBuilt: 1985 },
    sale: { lastSaleDate: "2012-09-10", lastSalePrice: 240_000 },
    openLien: { totalOpenLienBalance: 290_000, mortgages: [{ loanType: "Conventional", interestRate: 5.2, loanAmount: 320_000, currentEstimatedBalance: 290_000, recordingDate: "2012-09-10" }] },
    quickLists: { ownerOccupied: true, preforeclosure: true },
  },
  {
    _id: "p-tax-1",
    address: { street: "560 Lander St", city: "Reno", state: "NV", zip: "89519" },
    owner: { fullName: "Greg & Lin Park", names: ["Greg Park", "Lin Park"], mailingAddress: { city: "Sacramento", state: "CA", zip: "95814" } },
    valuation: { estimatedValue: 700_000 },
    assessment: { assessedValue: 245_000 },
    building: { yearBuilt: 1990 },
    sale: { lastSaleDate: "2015-02-01", lastSalePrice: 365_000 },
    openLien: { totalOpenLienBalance: 480_000, mortgages: [{ loanType: "Conventional", interestRate: 4.0, loanAmount: 500_000, currentEstimatedBalance: 480_000, recordingDate: "2015-02-01" }] },
    quickLists: { absenteeOwner: true, outOfStateOwner: true, taxDelinquent: true },
  },
  {
    _id: "p-assume-1",
    address: { street: "3300 Mountain Crest Way", city: "Reno", state: "NV", zip: "89511" },
    owner: { fullName: "Sofia Ramirez", names: ["Sofia Ramirez"], mailingAddress: { street: "3300 Mountain Crest Way", city: "Reno", state: "NV", zip: "89511" } },
    valuation: { estimatedValue: 590_000 },
    assessment: { assessedValue: 206_000 },
    building: { yearBuilt: 2008 },
    sale: { lastSaleDate: "2021-04-15", lastSalePrice: 505_000 },
    openLien: { totalOpenLienBalance: 480_000, mortgages: [{ loanType: "FHA", interestRate: 3.2, loanAmount: 495_000, currentEstimatedBalance: 480_000, recordingDate: "2021-04-15" }] },
    quickLists: { ownerOccupied: true },
  },
  {
    _id: "p-vacant-1",
    address: { street: "915 Ralston St", city: "Reno", state: "NV", zip: "89509" },
    owner: { fullName: "Estate of Helen Brooks", names: ["Estate of Helen Brooks"], mailingAddress: { city: "Portland", state: "OR", zip: "97205" } },
    valuation: { estimatedValue: 430_000 },
    assessment: { assessedValue: 150_000 },
    building: { yearBuilt: 1972 },
    sale: { lastSaleDate: "2009-11-05", lastSalePrice: 205_000 },
    openLien: { totalOpenLienBalance: 190_000, mortgages: [{ loanType: "Conventional", interestRate: 7.1, loanAmount: 230_000, currentEstimatedBalance: 190_000, recordingDate: "2009-11-05" }] },
    quickLists: { absenteeOwner: true, outOfStateOwner: true, vacant: true },
  },
  {
    _id: "p-retail-1",
    address: { street: "650 Mayberry Dr", city: "Reno", state: "NV", zip: "89519" },
    owner: { fullName: "Kevin & Amy Sato", names: ["Kevin Sato", "Amy Sato"], mailingAddress: { street: "650 Mayberry Dr", city: "Reno", state: "NV", zip: "89519" } },
    valuation: { estimatedValue: 750_000 },
    assessment: { assessedValue: 262_000 },
    building: { yearBuilt: 2016 },
    sale: { lastSaleDate: "2023-05-20", lastSalePrice: 690_000 },
    openLien: { totalOpenLienBalance: 150_000, mortgages: [{ loanType: "Conventional", interestRate: 7.5, loanAmount: 160_000, currentEstimatedBalance: 150_000, recordingDate: "2023-05-20" }] },
    quickLists: { ownerOccupied: true, highEquity: true },
  },
  {
    _id: "p-llc-1",
    address: { street: "5125 Thunder Ridge Cir", city: "Reno", state: "NV", zip: "89511" },
    owner: { fullName: "Sierra Vista Holdings LLC", names: ["Sierra Vista Holdings LLC"], mailingAddress: { city: "Incline Village", state: "NV", zip: "89451" } },
    valuation: { estimatedValue: 910_000 },
    assessment: { assessedValue: 318_000 },
    building: { yearBuilt: 2002 },
    sale: { lastSaleDate: "2014-07-01", lastSalePrice: 540_000 },
    openLien: { totalOpenLienBalance: 590_000, mortgages: [{ loanType: "Conventional", interestRate: 6.8, loanAmount: 620_000, currentEstimatedBalance: 590_000, recordingDate: "2017-03-01" }] },
    quickLists: { absenteeOwner: true },
  },
  {
    _id: "p-trust-1",
    address: { street: "330 Hillcrest Dr", city: "Reno", state: "NV", zip: "89509" },
    owner: { fullName: "The Robert Klein Living Trust", names: ["The Robert Klein Living Trust"], mailingAddress: { street: "330 Hillcrest Dr", city: "Reno", state: "NV", zip: "89509" } },
    valuation: { estimatedValue: 600_000 },
    assessment: { assessedValue: 210_000 },
    building: { yearBuilt: 1988 },
    sale: { lastSaleDate: "2003-10-12", lastSalePrice: 220_000 },
    openLien: { totalOpenLienBalance: 0, mortgages: [] },
    quickLists: { ownerOccupied: true, freeAndClear: true, highEquity: true },
  },
  {
    _id: "p-wrap-1",
    address: { street: "412 Stewart St", city: "Reno", state: "NV", zip: "89519" },
    owner: { fullName: "Thomas Reed", names: ["Thomas Reed"], mailingAddress: { street: "412 Stewart St", city: "Reno", state: "NV", zip: "89519" } },
    valuation: { estimatedValue: 820_000 },
    assessment: { assessedValue: 287_000 },
    building: { yearBuilt: 1999 },
    sale: { lastSaleDate: "2013-08-01", lastSalePrice: 360_000 },
    openLien: { totalOpenLienBalance: 300_000, mortgages: [{ loanType: "Conventional", interestRate: 3.5, loanAmount: 380_000, currentEstimatedBalance: 300_000, recordingDate: "2020-10-01" }] },
    quickLists: { ownerOccupied: true },
  },
  {
    _id: "p-va-1",
    address: { street: "1820 Plumb Ln", city: "Reno", state: "NV", zip: "89509" },
    owner: { fullName: "Jason Cole", names: ["Jason Cole"], mailingAddress: { street: "1820 Plumb Ln", city: "Reno", state: "NV", zip: "89509" } },
    valuation: { estimatedValue: 510_000 },
    assessment: { assessedValue: 178_000 },
    building: { yearBuilt: 2010 },
    sale: { lastSaleDate: "2019-12-01", lastSalePrice: 430_000 },
    openLien: { totalOpenLienBalance: 400_000, mortgages: [{ loanType: "VA", interestRate: 2.6, loanAmount: 415_000, currentEstimatedBalance: 400_000, recordingDate: "2020-11-20" }] },
    quickLists: { ownerOccupied: true },
  },
  {
    _id: "p-highrate-1",
    address: { street: "6040 Wolf Run Ct", city: "Reno", state: "NV", zip: "89511" },
    owner: { fullName: "Walter & Joan Pierce", names: ["Walter Pierce", "Joan Pierce"], mailingAddress: { street: "6040 Wolf Run Ct", city: "Reno", state: "NV", zip: "89511" } },
    valuation: { estimatedValue: 680_000 },
    assessment: { assessedValue: 238_000 },
    building: { yearBuilt: 1996 },
    sale: { lastSaleDate: "2011-03-15", lastSalePrice: 295_000 },
    openLien: { totalOpenLienBalance: 200_000, mortgages: [{ loanType: "Conventional", interestRate: 7.8, loanAmount: 240_000, currentEstimatedBalance: 200_000, recordingDate: "2023-01-10" }] },
    quickLists: { ownerOccupied: true, highEquity: true },
  },
  {
    _id: "p-oos-1",
    address: { street: "275 Caughlin Pkwy", city: "Reno", state: "NV", zip: "89519" },
    owner: { fullName: "Frank Delgado", names: ["Frank Delgado"], mailingAddress: { city: "Austin", state: "TX", zip: "78701" } },
    valuation: { estimatedValue: 660_000 },
    assessment: { assessedValue: 231_000 },
    building: { yearBuilt: 1993 },
    sale: { lastSaleDate: "2006-05-01", lastSalePrice: 320_000 },
    openLien: { totalOpenLienBalance: 360_000, mortgages: [{ loanType: "Conventional", interestRate: 5.9, loanAmount: 400_000, currentEstimatedBalance: 360_000, recordingDate: "2016-06-01" }] },
    quickLists: { absenteeOwner: true, outOfStateOwner: true },
  },
];

const HERO_SKIPTRACE: Record<string, RawSkipTrace> = {
  "p-ins-1": { phones: [{ number: "+17755550101", type: "mobile", dnc: false }, { number: "+17755550102", type: "landline", dnc: false }], emails: ["h.mercer@example.com"] },
  "p-creative-1": { phones: [{ number: "+17755550111", type: "mobile", dnc: false }], emails: ["foss.family@example.com"] },
  "p-fc-1": { phones: [{ number: "+17755550121", type: "mobile", dnc: false }, { number: "+17755550122", type: "landline", dnc: true }], emails: ["p.nguyen@example.com"] },
  "p-pf-1": { phones: [{ number: "+17755550131", type: "mobile", dnc: false }], emails: [] },
  "p-tax-1": { phones: [{ number: "+17755550141", type: "mobile", dnc: false }], emails: ["park.gl@example.com"] },
  "p-assume-1": { phones: [{ number: "+17755550151", type: "mobile", dnc: false }], emails: ["sofia.ramirez@example.com"] },
  "p-llc-1": { phones: [{ number: "+17755550161", type: "mobile", dnc: false }], emails: ["agent@sierravista-holdings.example.com"] },
  "p-trust-1": { phones: [{ number: "+17755550171", type: "mobile", dnc: false }], emails: [] },
  "p-wrap-1": { phones: [{ number: "+17755550181", type: "mobile", dnc: false }], emails: ["t.reed@example.com"] },
  "p-va-1": { phones: [{ number: "+17755550191", type: "mobile", dnc: false }], emails: [] },
  "p-highrate-1": { phones: [{ number: "+17755550201", type: "mobile", dnc: true }, { number: "+17755550202", type: "landline", dnc: false }], emails: [] },
  "p-oos-1": { phones: [{ number: "+17755550211", type: "mobile", dnc: false }], emails: [] },
  "p-retail-1": { phones: [{ number: "+17755550221", type: "mobile", dnc: false }], emails: [] },
  // p-vacant-1 intentionally absent: exercises the "no reachable contact" path.
};

// The full sandbox farm: hero leads (with lat/lng filled in) + a few hundred
// procedurally-generated Reno properties so the demo looks like a real run.
const GENERATED = generateSandboxProperties(286);

export const SANDBOX_PROPERTIES: RawProperty[] = [
  ...HERO_PROPERTIES.map(withGeoIfMissing),
  ...GENERATED.properties,
];

export const SANDBOX_SKIPTRACE: Record<string, RawSkipTrace> = {
  ...HERO_SKIPTRACE,
  ...GENERATED.skiptrace,
};
