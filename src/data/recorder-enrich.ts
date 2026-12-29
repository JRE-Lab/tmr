// src/data/recorder-enrich.ts
// Join the (name-keyed) recorder index onto a property: search by the assessor
// owner name, then attach the current foreclosure stage and the deed-of-trust
// origination date. The origination date is recorded as a lien `recordingDate`
// so estimateLoan models the rate from it (the loan AMOUNT lives in the paid
// document image, not the free index — so balance stays unmodeled here).

import type { NormalizedProperty } from "../types/property";
import type { RecorderSource } from "./recorder";
import { deriveForeclosure, deriveOrigination } from "./recorder-derive";

export async function enrichFromRecorder(
  property: NormalizedProperty,
  source: RecorderSource,
): Promise<NormalizedProperty> {
  const ownerName = property.owner.rawNames[0];
  if (!ownerName) return property;

  const docs = await source.searchByName(ownerName);
  if (docs.length === 0) return property;

  const foreclosure = deriveForeclosure(docs);
  if (foreclosure) property.foreclosure = foreclosure;

  const origination = deriveOrigination(docs);
  if (origination) {
    // Record the open DoT so the rate is modeled from its vintage. Update the
    // primary lien's date if one exists, else add a date-only lien.
    if (property.liens.length > 0) {
      property.liens[0]!.recordingDate = property.liens[0]!.recordingDate ?? origination;
    } else {
      property.liens.push({ loanType: "unknown", recordingDate: origination });
    }
  }

  return property;
}
