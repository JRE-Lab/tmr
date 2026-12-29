// src/routes/Leads.tsx
// Leads route: full ranked, sortable, filterable table. Plain accessible <table>
// (no heavy grid lib). Columns: rank, address, est value, paired ember/sage
// score bars, top signal, contact dots, structure chips, contactable + confidence
// chips. Row click opens the shared drawer. The table scrolls horizontally on
// narrow screens; filters stack and the search input goes full-width.

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { Confidence, LeadRow, QuadrantKey } from "../api";
import { useLeads } from "../hooks";
import {
  fmtAddress,
  fmtMoney,
  humanize,
  quadrantLabel,
} from "../lib/format";
import { useSelection } from "../lib/selection";
import { ScoreBars } from "../components/ScoreBars";
import {
  Card,
  Chip,
  ConfidenceChip,
  ContactableChip,
  ContactDots,
  Skeleton,
  StateBlock,
} from "../components/ui";

type SortKey =
  | "rank"
  | "traditional"
  | "creative"
  | "estimatedValue"
  | "confidence";
type SortDir = "asc" | "desc";

type ContactFilter = "all" | "yes" | "no";

const CONF_RANK: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };

export function Leads() {
  const { data, isLoading, isError, error, refetch } = useLeads();
  const { select } = useSelection();

  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [quad, setQuad] = useState<QuadrantKey | "all">("all");
  const [structure, setStructure] = useState<string>("all");
  const [contact, setContact] = useState<ContactFilter>("all");
  const [q, setQ] = useState("");

  const structures = useMemo(() => {
    const set = new Set<string>();
    (data ?? []).forEach((l) => l.structures.forEach((s) => set.add(s)));
    return Array.from(set).sort();
  }, [data]);

  const rows = useMemo(() => {
    let r = (data ?? []).slice();
    if (quad !== "all") r = r.filter((l) => l.quadrant === quad);
    if (structure !== "all")
      r = r.filter((l) => l.structures.includes(structure));
    if (contact === "yes") r = r.filter((l) => l.hasPhone || l.hasEmail);
    if (contact === "no") r = r.filter((l) => !l.hasPhone && !l.hasEmail);
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      r = r.filter(
        (l) =>
          fmtAddress(l.address).toLowerCase().includes(needle) ||
          l.owner.toLowerCase().includes(needle) ||
          humanize(l.topSignal ?? "").toLowerCase().includes(needle),
      );
    }
    const dir = sortDir === "asc" ? 1 : -1;
    r.sort((a, b) => {
      let av: number;
      let bv: number;
      if (sortKey === "confidence") {
        av = CONF_RANK[a.confidence];
        bv = CONF_RANK[b.confidence];
      } else {
        av = (a[sortKey] ?? 0) as number;
        bv = (b[sortKey] ?? 0) as number;
      }
      return (av - bv) * dir;
    });
    return r;
  }, [data, quad, structure, contact, q, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      // ranks ascend; scores/value default to descending (best first)
      setSortDir(key === "rank" ? "asc" : "desc");
    }
  }

  if (isLoading) return <LeadsSkeleton />;

  if (isError || !data) {
    return (
      <Card className="overflow-hidden">
        <StateBlock
          tone="danger"
          title="Couldn’t load leads"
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg text-ink">Leads</h2>
        <span className="tnum text-xs text-muted">
          {rows.length} of {data.length}
        </span>
      </div>

      {/* Filters — stack on mobile, row on larger screens */}
      <Card className="flex flex-col gap-2 p-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Select
          label="Quadrant"
          value={quad}
          onChange={(v) => setQuad(v as QuadrantKey | "all")}
          options={[
            { value: "all", label: "All quadrants" },
            { value: "golden_handcuffs", label: quadrantLabel.golden_handcuffs },
            { value: "hot_both", label: quadrantLabel.hot_both },
            { value: "distress_retail", label: quadrantLabel.distress_retail },
            { value: "cold", label: quadrantLabel.cold },
          ]}
        />
        <Select
          label="Structure"
          value={structure}
          onChange={setStructure}
          options={[
            { value: "all", label: "Any structure" },
            ...structures.map((s) => ({ value: s, label: humanize(s) })),
          ]}
        />
        <Select
          label="Contact"
          value={contact}
          onChange={(v) => setContact(v as ContactFilter)}
          options={[
            { value: "all", label: "Any contact" },
            { value: "yes", label: "Has contact" },
            { value: "no", label: "No contact" },
          ]}
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter address, owner, signal…"
          className="w-full min-w-[180px] rounded-chip border border-hairline bg-surface px-3 py-1.5 text-sm text-ink outline-none placeholder:text-muted focus:border-ember/40 sm:ml-auto sm:w-auto sm:flex-1"
        />
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto scroll-fade">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline bg-surface text-left">
                <Th sortable onClick={() => toggleSort("rank")} active={sortKey === "rank"} dir={sortDir} className="w-12">
                  #
                </Th>
                <Th>Address</Th>
                <Th
                  sortable
                  onClick={() => toggleSort("estimatedValue")}
                  active={sortKey === "estimatedValue"}
                  dir={sortDir}
                  className="text-right"
                >
                  Est value
                </Th>
                <Th
                  sortable
                  onClick={() => toggleSort("traditional")}
                  active={sortKey === "traditional"}
                  dir={sortDir}
                  className="w-44"
                >
                  Scores
                </Th>
                <Th>Top signal</Th>
                <Th className="w-14">Contact</Th>
                <Th>Structures</Th>
                <Th
                  sortable
                  onClick={() => toggleSort("confidence")}
                  active={sortKey === "confidence"}
                  dir={sortDir}
                  className="w-36"
                >
                  Quality
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-0">
                    <StateBlock
                      title="No leads match these filters"
                      body="Loosen a filter or clear the search to see more."
                    />
                  </td>
                </tr>
              )}
              {rows.map((l, i) => (
                <Row key={l.propertyId} lead={l} index={i} onSelect={select} />
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Row({
  lead,
  index,
  onSelect,
}: {
  lead: LeadRow;
  index: number;
  onSelect: (id: string) => void;
}) {
  const contactable = lead.hasPhone || lead.hasEmail;
  return (
    <motion.tr
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, delay: Math.min(0.3, index * 0.012) }}
      onClick={() => onSelect(lead.propertyId)}
      className="group cursor-pointer border-b border-hairline transition-colors last:border-0 hover:bg-paper"
    >
      <td className="tnum px-3 py-2.5 text-muted">{lead.rank}</td>
      <td className="px-3 py-2.5">
        <div className="truncate font-medium text-ink group-hover:text-ember">
          {lead.address.line1}
        </div>
        <div className="tnum truncate text-xs text-muted">
          {lead.address.city}, {lead.address.state} {lead.address.zip}
          {lead.owner && lead.owner !== "unknown" ? ` · ${lead.owner}` : ""}
        </div>
      </td>
      <td className="tnum px-3 py-2.5 text-right text-ink">
        {fmtMoney(lead.estimatedValue)}
      </td>
      <td className="px-3 py-2.5">
        <ScoreBars traditional={lead.traditional} creative={lead.creative} />
      </td>
      <td className="px-3 py-2.5">
        {lead.topSignal ? (
          <span className="evidence text-[13px] text-muted">{humanize(lead.topSignal)}</span>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className="px-3 py-2.5">
        <ContactDots hasPhone={lead.hasPhone} hasEmail={lead.hasEmail} />
      </td>
      <td className="px-3 py-2.5">
        <div className="flex flex-wrap gap-1">
          {lead.structures.length === 0 ? (
            <span className="text-muted">—</span>
          ) : (
            lead.structures.map((s) => (
              <Chip key={s} tone="sage">
                {humanize(s)}
              </Chip>
            ))
          )}
        </div>
      </td>
      <td className="px-3 py-2.5">
        <div className="flex flex-col items-start gap-1">
          <ContactableChip contactable={contactable} />
          <ConfidenceChip confidence={lead.confidence} />
        </div>
      </td>
    </motion.tr>
  );
}

function Th({
  children,
  className = "",
  sortable = false,
  active = false,
  dir,
  onClick,
}: {
  children?: React.ReactNode;
  className?: string;
  sortable?: boolean;
  active?: boolean;
  dir?: SortDir;
  onClick?: () => void;
}) {
  return (
    <th
      className={`px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted ${
        sortable ? "cursor-pointer select-none hover:text-ink" : ""
      } ${className}`}
      onClick={onClick}
      aria-sort={
        active ? (dir === "asc" ? "ascending" : "descending") : undefined
      }
      scope="col"
    >
      <span className="inline-flex items-center gap-1">
        {children}
        {sortable && active && (
          <span className="text-ember">{dir === "asc" ? "▲" : "▼"}</span>
        )}
      </span>
    </th>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      <span className="hidden sm:inline">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-chip border border-hairline bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-ember/40 sm:w-auto"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function LeadsSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-3 w-16" />
      </div>
      <Card className="flex flex-col gap-2 p-3 sm:flex-row sm:flex-wrap">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full sm:w-32" />
        ))}
        <Skeleton className="h-8 w-full sm:ml-auto sm:w-48" />
      </Card>
      <Card className="overflow-hidden p-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 border-b border-hairline py-3 last:border-0"
          >
            <Skeleton className="h-4 w-6" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-8 w-28" />
            <Skeleton className="hidden h-4 w-20 sm:block" />
          </div>
        ))}
      </Card>
    </div>
  );
}
