// src/commands/county-ingest.ts
// Demonstrates the $0 county-direct path end-to-end: load Washoe assessor parcels
// (sandbox sample, or the live GSA_QuickInfo bulk when WASHOE_BULK_URL is set),
// run them through the SAME deterministic scoring engine as the BatchData path,
// and print the top leads. Proves county data flows through scoreProperty without
// a vendor. Liens/foreclosure come from the recorder feed (wired next), so
// assessor-only leads lean free-and-clear / creative.
//
//   npm run county:washoe                 # sandbox sample
//   WASHOE_BULK_URL=<zip-url> npm run county:washoe   # live bulk

import { pathToFileURL } from "node:url";
import { loadFarm } from "../config/farm";
import { WashoeCountySource } from "../data/county";
import { WashoeRecorderSource, type RecorderDoc } from "../data/recorder";
import { enrichFromRecorder } from "../data/recorder-enrich";
import { scoreProperty } from "./run-slice";

// Sandbox recorder fixtures keyed by the sample owners — demonstrates the
// name-keyed assessor->recorder join: a NOD lands a foreclosure stage; a DoT
// lands an origination date; a reconveyance means free-and-clear.
const SAMPLE_RECORDER: Record<string, RecorderDoc[]> = {
  "SMITH JOHN & JANE": [
    { type: "deed_of_trust", recordedDate: "2021-04-10" },
    { type: "notice_of_default", recordedDate: "2026-03-01" },
  ],
  "ESTATE OF MARY ROE": [
    { type: "deed_of_trust", recordedDate: "2003-02-20" },
    { type: "reconveyance", recordedDate: "2010-01-05" },
  ],
};

export async function main(): Promise<void> {
  const farm = await loadFarm();
  const bulkUrl = process.env.WASHOE_BULK_URL;
  const src = new WashoeCountySource({
    sandbox: !bulkUrl,
    ...(bulkUrl ? { bulkUrl } : {}),
    highRiskZips: farm.highRiskZips,
  });

  const props = await src.loadProperties();
  const asOf = new Date();

  // Join the recorder index (sandbox fixtures here; live is ToS-gated) to attach
  // foreclosure stage + deed-of-trust origination before scoring.
  const recorder = new WashoeRecorderSource({ sandbox: true, fixtures: SAMPLE_RECORDER });
  for (const p of props) await enrichFromRecorder(p, recorder);
  const scored = props
    .map((p) => scoreProperty(p, asOf))
    .sort((a, b) => b.scores.traditional + b.scores.creative - (a.scores.traditional + a.scores.creative));

  // eslint-disable-next-line no-console
  console.log(`Washoe county-direct: ${props.length} parcels (${bulkUrl ? "LIVE bulk" : "sandbox sample"})`);
  for (const l of scored.slice(0, 10)) {
    const structures = (l.creativeStructures ?? []).join("/") || "—";
    // eslint-disable-next-line no-console
    console.log(
      `  T${l.scores.traditional}/C${l.scores.creative}  ${l.address.line1}, ${l.address.city}  ` +
        `[${l.topSignals.join(", ") || "no signals"}]  ${structures}`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
  });
}
