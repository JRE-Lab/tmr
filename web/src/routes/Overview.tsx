// src/routes/Overview.tsx
// Overview route: KPI band (odometer counters), Today's picks strip (top 3,
// primary emphasized — a horizontal snap-carousel on narrow screens), the
// Propensity Field scatter, and the "How to read the scores" guide panel
// rendered from guide data BELOW the scatter (traditional/creative bands, the
// 2x2 quadrant reading, and a why-trust note).

import { motion } from "framer-motion";
import type { Guide, Pick, QuadrantKey } from "../api";
import { useOverview } from "../hooks";
import { quadrantColor, quadrantLabel, tokens } from "../lib/format";
import { useSelection } from "../lib/selection";
import { Odometer } from "../components/Odometer";
import { PropensityField } from "../components/PropensityField";
import { ScoreBars } from "../components/ScoreBars";
import {
  Card,
  Chip,
  ContactableChip,
  Skeleton,
  StateBlock,
} from "../components/ui";
import { Leads } from "./Leads";

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const item = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } },
};

export function Overview() {
  const { data, isLoading, isError, error, refetch } = useOverview();
  const { select } = useSelection();

  if (isLoading) return <OverviewSkeleton />;

  if (isError || !data) {
    return (
      <Card className="overflow-hidden">
        <StateBlock
          tone="danger"
          title="Couldn’t load the overview"
          body={String((error as Error)?.message ?? "Unknown error.")}
          action={
            <button
              onClick={() => refetch()}
              className="rounded-chip border border-hairline bg-surface px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-paper"
            >
              Retry
            </button>
          }
        />
      </Card>
    );
  }

  const { counts, quadrantMix, picks, scatter, guide } = data;
  const empty = scatter.length === 0 && picks.length === 0;

  return (
    <motion.div
      variants={stagger}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6"
    >
      {/* KPI band */}
      <motion.div variants={item} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Scanned" value={counts.scanned} />
        <Kpi label="Scored" value={counts.scored} />
        <Kpi label="Contacted" value={counts.contacted} />
        <Kpi
          label="Golden handcuffs"
          value={quadrantMix.golden_handcuffs}
          accent={tokens.sage}
        />
      </motion.div>

      {empty ? (
        <motion.div variants={item}>
          <Card className="overflow-hidden">
            <StateBlock
              title="No farm results yet"
              body="Run the farm to scan, score, and surface seller leads. Results will appear here as a propensity field and a ranked list."
            />
          </Card>
        </motion.div>
      ) : (
        <>
          {/* Today's picks */}
          <motion.section variants={item}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="font-display text-lg text-ink">Today’s picks</h2>
              <span className="tnum text-xs text-muted sm:hidden">swipe →</span>
            </div>
            {picks.length === 0 ? (
              <Card className="p-5 text-sm text-muted">
                No picks yet — run the farm.
              </Card>
            ) : (
              <div
                className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scroll-fade sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 md:grid-cols-3"
                role="list"
              >
                {picks.slice(0, 3).map((p) => (
                  <PickCard key={p.propertyId} pick={p} onSelect={select} />
                ))}
              </div>
            )}
          </motion.section>

          {/* Left rail: Propensity Field + guide · Main: the ranked leads table */}
          <motion.section
            variants={item}
            className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]"
          >
            <div className="flex flex-col gap-6">
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <h2 className="font-display text-lg text-ink">Propensity Field</h2>
                  <span className="tnum text-xs text-muted">
                    {scatter.length} props · tap a dot
                  </span>
                </div>
                <Card className="p-3 sm:p-4">
                  <PropensityField points={scatter} onSelect={select} />
                </Card>
              </div>
              <div>
                <h2 className="font-display mb-2 text-lg text-ink">
                  How to read the scores
                </h2>
                <GuidePanel guide={guide} />
              </div>
            </div>
            <div className="min-w-0">
              <Leads />
            </div>
          </motion.section>
        </>
      )}
    </motion.div>
  );
}

function Kpi({
  label,
  value,
  accent = tokens.ink,
}: {
  label: string;
  value: number;
  accent?: string;
}) {
  return (
    <Card className="p-4 transition-shadow hover:shadow-md">
      <div className="text-[11px] uppercase tracking-wide text-muted">
        {label}
      </div>
      <Odometer
        value={value}
        className="font-display tnum mt-1 block text-3xl leading-none sm:text-4xl"
      />
      <div
        className="mt-2 h-0.5 w-8 rounded-full"
        style={{ background: accent }}
      />
    </Card>
  );
}

function PickCard({
  pick,
  onSelect,
}: {
  pick: Pick;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      role="listitem"
      onClick={() => onSelect(pick.propertyId)}
      className={`group min-w-[78%] shrink-0 snap-start rounded-card border bg-surfaceRaised p-4 text-left shadow-stamp transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-ember/40 sm:min-w-0 ${
        pick.primary ? "border-ember/50 ring-1 ring-ember/20" : "border-hairline"
      }`}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="tnum text-[11px] text-muted">#{pick.priority}</span>
        {pick.primary ? (
          <Chip tone="ember">primary</Chip>
        ) : (
          <ContactableChip contactable={pick.contactable} />
        )}
      </div>
      <div className="truncate text-sm font-medium text-ink">
        {pick.address.line1}
      </div>
      <div className="tnum truncate text-xs text-muted">
        {pick.address.city}, {pick.address.state} {pick.address.zip}
      </div>
      <div className="mt-3">
        <ScoreBars traditional={pick.traditional} creative={pick.creative} />
      </div>
    </button>
  );
}

function GuidePanel({ guide }: { guide: Guide }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3">
        {/* Traditional bands */}
        <Card className="p-4 transition-shadow hover:shadow-md">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ember">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: tokens.ember }}
            />
            Traditional — list-and-sell pressure
          </h3>
          <ul className="flex flex-col gap-2">
            {guide.traditionalBands.map((b) => (
              <li key={b.key} className="flex items-baseline gap-2">
                <span className="tnum w-9 shrink-0 text-xs text-muted">
                  {b.min}+
                </span>
                <div>
                  <span className="text-sm font-medium text-ink">{b.label}</span>{" "}
                  <span className="evidence text-[13px] text-muted">{b.blurb}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        {/* Creative levels */}
        <Card className="p-4 transition-shadow hover:shadow-md">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-sage">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: tokens.sage }}
            />
            Creative — terms / sub-to fit
          </h3>
          <ul className="flex flex-col gap-2">
            {guide.creativeLevels.map((b) => (
              <li key={b.key} className="flex items-baseline gap-2">
                <span className="tnum w-9 shrink-0 text-xs text-muted">
                  {b.min}+
                </span>
                <div>
                  <span className="text-sm font-medium text-ink">{b.label}</span>{" "}
                  <span className="evidence text-[13px] text-muted">{b.blurb}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* The 2x2 quadrant reading — a literal field map echoing the scatter */}
      <Card className="p-4 transition-shadow hover:shadow-md">
        <h3 className="mb-1 text-sm font-semibold text-ink">
          Reading the field — the 2×2
        </h3>
        <p className="mb-3 text-[13px] text-muted">
          Traditional runs left→right, creative bottom→top. Where a property lands
          tells you how to approach it.
        </p>
        <QuadrantMap guide={guide} />
      </Card>

    </div>
  );
}

// A literal 2x2 grid mirroring the Propensity Field axes, each cell labeled and
// washed by the same quadrant tone. Golden handcuffs sits top-left (low T, high
// C) exactly as in the scatter.
function QuadrantMap({ guide }: { guide: Guide }) {
  // visual grid order (row-major): top-left, top-right, bottom-left, bottom-right
  const order: QuadrantKey[] = [
    "golden_handcuffs",
    "hot_both",
    "cold",
    "distress_retail",
  ];
  const wash: Record<QuadrantKey, string> = {
    golden_handcuffs: tokens.goldenWash,
    hot_both: "#F5EFD9",
    cold: "#F1ECE2",
    distress_retail: tokens.distressWash,
  };
  return (
    <div className="relative">
      <div className="grid grid-cols-2 gap-1.5">
        {order.map((k) => (
          <div
            key={k}
            className="rounded-chip border border-hairline p-3"
            style={{ background: wash[k] }}
          >
            <div className="mb-1 flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: quadrantColor[k] }}
              />
              <span className="text-[13px] font-semibold text-ink">
                {guide.quadrants[k]?.label ?? quadrantLabel[k]}
              </span>
            </div>
            <p className="evidence text-[12px] leading-snug text-muted">
              {guide.quadrants[k]?.blurb}
            </p>
          </div>
        ))}
      </div>
      {/* axis hints */}
      <div className="mt-2 flex items-center justify-between text-[10px] uppercase tracking-wide text-muted">
        <span className="text-sage">↑ creative</span>
        <span className="text-ember">traditional →</span>
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-2 h-8 w-16" />
            <Skeleton className="mt-2 h-0.5 w-8" />
          </Card>
        ))}
      </div>
      <div>
        <Skeleton className="mb-2 h-5 w-32" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="p-4">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-2 h-4 w-40" />
              <Skeleton className="mt-3 h-2 w-full" />
              <Skeleton className="mt-2 h-2 w-full" />
            </Card>
          ))}
        </div>
      </div>
      <div>
        <Skeleton className="mb-2 h-5 w-40" />
        <Card className="p-4">
          <Skeleton className="h-[320px] w-full" />
        </Card>
      </div>
    </div>
  );
}
