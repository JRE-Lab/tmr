// src/types/mls.ts
// MLS listing-history shapes. A property's prior listing activity is high-value
// seller intelligence: an expired or withdrawn listing means the owner WANTED to
// sell and couldn't, and price cuts / repeat relistings signal motivation. This
// is the canonical internal shape an MLS connector (Spark, MLSGrid, Trestle, …)
// normalizes into — see src/data/mls.ts for the source interface.

export type MlsStatus =
  | "active"
  | "pending"
  | "sold"
  | "expired"
  | "withdrawn"
  | "cancelled";

/** One listing lifecycle (a single MLS listing record for the property). */
export interface MlsListingEvent {
  listingId: string;
  status: MlsStatus;
  /** ISO date the property went on market for this listing. */
  listDate: string;
  /** Original list price for this listing. */
  listPrice: number;
  /** ISO date the listing reached its terminal status (sold/expired/withdrawn); undefined while active/pending. */
  statusDate?: string;
  /** Latest/closing price if it moved off listPrice (price reductions or sale price). */
  closePrice?: number;
}

/** A property's full listing history, oldest listing first by convention. */
export interface MlsHistory {
  propertyId: string;
  listings: MlsListingEvent[];
}
