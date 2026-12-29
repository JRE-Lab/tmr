// src/signals/insurance-distress.ts
// Region-specific edge. Per-property insurance non-renewal data is not public,
// so we model it as a risk-weighted composite: a high wildfire-risk zone AND a
// mortgage present (the lender requires continuous fire coverage, so loss of
// coverage forces a sale). `wildfireRiskScore` comes from ATTOM/risk data; until
// that is wired, farm.highRiskZips drives the normalize-stage proxy.
//
// FAIR HOUSING: this signal must stay strictly property-risk-based (wildfire
// zone + mortgage). Never let any protected-class or demographic attribute enter
// it. It reads only a numeric risk score and a boolean mortgage flag — nothing
// about the people who own the property.

import type { Signal } from "../types/lead";

const HIGH_RISK_THRESHOLD = 70; // tune against outcomes later

export function insuranceDistressSignal(input: {
  wildfireRiskScore?: number;
  hasMortgage: boolean;
}): Signal | null {
  const { wildfireRiskScore, hasMortgage } = input;
  if (wildfireRiskScore === undefined) return null; // never guess
  if (!hasMortgage) return null; // no lender coverage requirement
  if (wildfireRiskScore < HIGH_RISK_THRESHOLD) return null;

  // weight scales with risk above threshold (0..1 -> capped contribution)
  const intensity = Math.min(1, (wildfireRiskScore - HIGH_RISK_THRESHOLD) / (100 - HIGH_RISK_THRESHOLD));
  return {
    key: "insurance_distress",
    label: "Wildfire-insurance pressure",
    weight: 0.6 + 0.4 * intensity, // 0.6..1.0
    evidence: `High wildfire-risk zone (score ${wildfireRiskScore}) with a mortgage requiring continuous fire coverage; NV non-renewals up ~82% YoY and no FAIR Plan.`,
  };
}
