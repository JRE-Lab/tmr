// src/routes/Movers.tsx
// Movers tab: what changed between the two most recent runs — score deltas and
// newly-fired signals, biggest movers first. Empty until the farm has run twice.
// Display-only: the engine owns the scores; this just shows the diff. Row click
// opens the shared lead drawer.

import { motion } from "framer-motion";
import { useMovers } from "../hooks";
import { useSelection } from "../lib/selection";
import { fmtAddress, humanize } from "../lib/format";
import { Card, Chip, StateBlock, Skeleton } from "../components/ui";
import type { Mover } from "../api";

function Delta({ value }: { value: number }) {
  if (value === 0) return <span className="text-muted">·</span>;
  const up = value > 0;
  return (
    <span className={up ? "text-sage" : "text-ember"}>
      {up ? "▲" : "▼"} {Math.abs(value)}
    </span>
  );
}

function MoverRow({ mover }: { mover: Mover }) {
  const { select } = useSelection();
  return (
    <tr
      onClick={() => select(mover.propertyId)}
      className="cursor-pointer border-t border-hairline transition-colors hover:bg-surface"
    >
      <td className="px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-sm text-ink">{fmtAddress(mover.address)}</span>
          {mover.isNew && <Chip tone="brass">new</Chip>}
        </div>
      </td>
      <td className="tnum px-3 py-2.5 text-right text-ink">{mover.traditional}</td>
      <td className="tnum px-3 py-2.5 text-right">
        <Delta value={mover.traditionalDelta} />
      </td>
      <td className="tnum px-3 py-2.5 text-right text-ink">{mover.creative}</td>
      <td className="tnum px-3 py-2.5 text-right">
        <Delta value={mover.creativeDelta} />
      </td>
      <td className="px-3 py-2.5">
        <div className="flex flex-wrap gap-1">
          {mover.newSignals.length === 0 ? (
            <span className="text-muted">—</span>
          ) : (
            mover.newSignals.map((s) => (
              <Chip key={s} tone="sage">
                {humanize(s)}
              </Chip>
            ))
          )}
        </div>
      </td>
    </tr>
  );
}

export function Movers() {
  const { data, isLoading, isError } = useMovers();

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-xl text-ink">Movers</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          What changed between the two most recent runs — score shifts and newly
          fired signals, biggest movers first. This is where re-scoring earns its
          keep: a parcel that just entered foreclosure or had a price cut surfaces
          here the run it happens.
        </p>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-4">
            <Skeleton className="h-40 w-full" />
          </div>
        ) : isError ? (
          <StateBlock tone="danger" title="Couldn't load movers" body="The API request failed. Try again shortly." />
        ) : !data || data.from === null ? (
          <StateBlock
            title="No comparison yet"
            body="Movers compares the two most recent runs. Run the farm again (top-right) and they'll appear here."
          />
        ) : data.movers.length === 0 ? (
          <StateBlock
            title="Nothing moved"
            body={`No score changes between ${data.from} and ${data.to}. When real data shifts between runs, movers show up here.`}
          />
        ) : (
          <motion.table
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="w-full text-left text-sm"
          >
            <thead className="text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Property</th>
                <th className="px-3 py-2 text-right font-medium">Trad</th>
                <th className="px-3 py-2 text-right font-medium">Δ</th>
                <th className="px-3 py-2 text-right font-medium">Creative</th>
                <th className="px-3 py-2 text-right font-medium">Δ</th>
                <th className="px-3 py-2 font-medium">New signals</th>
              </tr>
            </thead>
            <tbody>
              {data.movers.map((m) => (
                <MoverRow key={m.propertyId} mover={m} />
              ))}
            </tbody>
          </motion.table>
        )}
      </Card>
      {data && data.to && (
        <p className="tnum text-xs text-muted">
          comparing {data.from} → {data.to}
        </p>
      )}
    </div>
  );
}

export default Movers;
