// tests/fixtures/batchdata-real-shape.ts
// Representative BatchData API response objects built from the documented field
// paths (developer.batchdata.com), used to test the adapter. These approximate
// the REAL response shape (top-level camelCase quickList booleans, names[],
// listing.yearBuilt, mortgageHistory[], valuation.ltv/equityPercent, etc.).
// Replace with an actual captured response after the first authenticated call.

export const REAL_PROPERTY_RESPONSE: any = {
  _id: "BD-REAL-1",
  address: {
    houseNumber: "4820",
    street: "4820 Sierra Pine Dr",
    city: "Reno",
    state: "NV",
    zip: "89511",
    zipPlus4: "1234",
    county: "Washoe",
    latitude: 39.41,
    longitude: -119.78,
  },
  names: [{ full: "Harold T Mercer", last: "Mercer" }],
  owner: {
    mailingAddress: { houseNumber: "100", street: "100 Oak Ave", city: "Pasadena", state: "CA", zip: "91101" },
  },
  valuation: {
    estimatedValue: 820_000,
    equityPercent: 32,
    ltv: 68,
    equityCurrentEstimatedBalance: 557_600,
    confidenceScore: 88,
  },
  listing: { yearBuilt: 1998, soldDate: "2004-05-12", soldPrice: 410_000, bedroomCount: 4 },
  deedHistory: [
    { saleDate: "2004-05-12", salePrice: 410_000, recordingDate: "2004-05-20", documentType: "Grant Deed" },
  ],
  mortgageHistory: [
    { loanType: "Conventional", interestRate: 6.5, loanAmount: 600_000, recordingDate: "2018-07-01", lenderName: "Wells Fargo" },
  ],
  // Top-level camelCase flag booleans (NOT inside a quickLists object):
  absenteeOwnerInState: false,
  absenteeOwnerOutOfState: true,
  outOfStateOwner: true,
  ownerOccupied: false,
  vacant: false,
  preforeclosure: false,
  taxDefault: false,
  freeAndClear: false,
  highEquity: false,
};

export const REAL_PROPERTY_FREE_AND_CLEAR: any = {
  _id: "BD-REAL-FC",
  address: { street: "1144 Monroe St", city: "Reno", state: "NV", zip: "89509" },
  names: [{ full: "Patricia Nguyen", last: "Nguyen" }],
  owner: { mailingAddress: { city: "Scottsdale", state: "AZ", zip: "85251" } },
  valuation: { estimatedValue: 560_000, equityPercent: 100, ltv: 0 },
  listing: { yearBuilt: 1979 },
  deedHistory: [{ saleDate: "2001-06-20", salePrice: 185_000, recordingDate: "2001-06-25" }],
  mortgageHistory: [],
  absenteeOwnerOutOfState: true,
  outOfStateOwner: true,
  freeAndClear: true,
  highEquity: true,
};

export const REAL_SKIPTRACE_RESPONSE: any = {
  status: { code: 200, text: "OK" },
  results: {
    persons: [
      {
        name: { first: "Harold", last: "Mercer" },
        phoneNumbers: [
          { number: "+17755550101", type: "Mobile", tested: true, reachable: true, score: 95, tcpa: false },
          { number: "+17755550102", type: "Land Line", tested: true, reachable: false, score: 50, tcpa: true },
        ],
        emails: [{ email: "h.mercer@example.com" }],
        dnc: { blacklisted: false },
      },
    ],
  },
};

export const REAL_SKIPTRACE_NO_MATCH: any = {
  status: { code: 200, text: "OK" },
  results: { persons: [] },
};
