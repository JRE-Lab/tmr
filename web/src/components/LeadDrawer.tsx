// src/components/LeadDrawer.tsx
// Shared lead detail drawer. Slides in from the right. Renders ONLY what the API
// returns (the engine is the source of truth): address/owner, the big dual
// scores, confidence + contactable chips, the authoritative score breakdown
// (each factor with evidence in Fraunces italic + a weight bar + points), the
// creative structures, contact with the DNC note, the intelligence brief, and
// outcome buttons that POST /api/leads/:id/outcome (tolerating a 404).

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Deal, OutcomeStatus, ScoreFactor } from "../api";
import { useLead, useOutcome } from "../hooks";
import { clamp, fmtMoney, humanize, tokens } from "../lib/format";
import { usePrefersReducedMotion } from "../lib/useReducedMotion";
import { BrassCountUp } from "./BrassCountUp";
import {
  Card,
  Chip,
  ConfidenceChip,
  ContactableChip,
  Skeleton,
} from "./ui";

interface Props {
  leadId: string | null;
  onClose: () => void;
}

const OUTCOMES: { status: OutcomeStatus; label: string }[] = [
  { status: "contacted", label: "Contacted" },
  { status: "listed", label: "Listed" },
  { status: "closed", label: "Closed" },
  { status: "dead", label: "Dead" },
];

export function LeadDrawer({ leadId, onClose }: Props) {
  const reduced = usePrefersReducedMotion();
  const open = !!leadId;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-ink/20"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden
          />
          <motion.aside
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[520px] flex-col bg-surface shadow-drawer"
            initial={reduced ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Lead detail"
          >
            <DrawerBody leadId={leadId!} onClose={onClose} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function DrawerBody({ leadId, onClose }: { leadId: string; onClose: () => void }) {
  const { data, isLoading, isError, error } = useLead(leadId);
  const outcome = useOutcome(leadId);
  const [acked, setAcked] = useState<OutcomeStatus | null>(null);

  function recordOutcome(status: OutcomeStatus) {
    setAcked(status);
    outcome.mutate({ status, note: "" });
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start justify-between gap-3 border-b border-hairline px-5 py-4">
        <div className="min-w-0">
          {data ? (
            <>
              <h2 className="font-display truncate text-lg leading-tight text-ink">
                {data.lead.address.line1}
              </h2>
              <p className="tnum truncate text-xs text-muted">
                {data.lead.address.city}, {data.lead.address.state}{" "}
                {data.lead.address.zip}
              </p>
              <p className="mt-1 truncate text-sm text-ink">
                {data.lead.owner.names.join(" & ") || "Unknown owner"}{" "}
                <span className="text-muted">· {data.lead.owner.entityType}</span>
              </p>
            </>
          ) : (
            <h2 className="font-display text-lg text-ink">Lead</h2>
          )}
        </div>
        <button
          onClick={onClose}
          className="rounded-chip border border-hairline px-2 py-1 text-sm text-muted transition-colors hover:bg-paper"
          aria-label="Close"
        >
          ✕
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {isLoading && (
          <div className="flex flex-col gap-5" aria-busy="true">
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-5 w-24" />
            </div>
            <Skeleton className="h-40" />
            <Skeleton className="h-28" />
          </div>
        )}
        {isError && (
          <div className="py-10 text-danger">
            Couldn’t load lead: {String((error as Error)?.message ?? "error")}
          </div>
        )}

        {data && (
          <div className="flex flex-col gap-5">
            {/* Big dual scores */}
            <div className="grid grid-cols-2 gap-3">
              <ScorePillar
                label="Traditional"
                value={data.lead.scores.traditional}
                color={tokens.ember}
              />
              <ScorePillar
                label="Creative"
                value={data.lead.scores.creative}
                color={tokens.sage}
              />
            </div>

            {/* Quality chips */}
            <div className="flex flex-wrap items-center gap-2">
              <ConfidenceChip confidence={data.quality.confidence} />
              <ContactableChip contactable={data.quality.contactable} />
              {data.lead.property.estimatedValue != null && (
                <Chip>est {fmtMoney(data.lead.property.estimatedValue)}</Chip>
              )}
            </div>

            {/* Score breakdown */}
            <section>
              <SectionTitle>Score breakdown</SectionTitle>
              <Card className="p-4">
                <div className="mb-3 flex items-baseline justify-between">
                  <span className="text-xs uppercase tracking-wide text-muted">
                    Traditional
                  </span>
                  <span className="tnum text-sm text-ember">
                    {data.breakdown.traditional.total}
                    <span className="text-muted">
                      {" "}
                      / {data.breakdown.traditional.cap}
                    </span>
                  </span>
                </div>
                <div className="flex flex-col divide-y divide-hairline">
                  {data.breakdown.traditional.factors.length === 0 && (
                    <p className="py-2 text-sm text-muted">
                      No scored signals on this lead.
                    </p>
                  )}
                  {data.breakdown.traditional.factors.map((f) => (
                    <FactorRow
                      key={f.key}
                      factor={f}
                      sumWeights={data.breakdown.traditional.sumWeights}
                    />
                  ))}
                </div>
                {data.breakdown.traditional.rawTotal >
                  data.breakdown.traditional.total && (
                  <p className="mt-1 border-t border-hairline pt-2 evidence text-xs text-muted">
                    Signals add to {data.breakdown.traditional.rawTotal} raw
                    points; the score saturates to{" "}
                    {data.breakdown.traditional.total} so strong leads keep
                    ranking separation near the top.
                  </p>
                )}
              </Card>
            </section>

            {/* Creative structures */}
            <section>
              <SectionTitle>Creative fit</SectionTitle>
              <Card className="flex flex-col gap-3 p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs uppercase tracking-wide text-muted">
                    Creative score
                  </span>
                  <span className="tnum text-sm text-sage">
                    {data.breakdown.creative.total}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.breakdown.creative.structures.length === 0 ? (
                    <span className="text-sm text-muted">
                      No creative structures matched.
                    </span>
                  ) : (
                    data.breakdown.creative.structures.map((s) => (
                      <Chip key={s} tone="sage">
                        {humanize(s)}
                      </Chip>
                    ))
                  )}
                </div>
                {data.breakdown.creative.hasLowRateLockIn && (
                  <p className="evidence text-sm text-sage">
                    A low locked-in rate to inherit — the golden-handcuffs edge.
                  </p>
                )}
              </Card>
            </section>

            {/* Contact */}
            {data.contact && (
              <section>
                <SectionTitle>Contact</SectionTitle>
                <Card className="flex flex-col gap-2 p-4">
                  {data.contact.phones.length > 0 ? (
                    (data.contact.phoneDetails &&
                    data.contact.phoneDetails.length === data.contact.phones.length
                      ? data.contact.phoneDetails
                      : data.contact.phones.map((number) => ({ number, type: undefined }))
                    ).map((p) => (
                      <div
                        key={p.number}
                        className="flex items-baseline justify-between gap-2"
                      >
                        <span className="tnum text-sm text-ink">{p.number}</span>
                        {p.type && (
                          <span className="text-xs uppercase tracking-wide text-muted">
                            {p.type}
                          </span>
                        )}
                      </div>
                    ))
                  ) : (
                    <span className="text-sm text-muted">No phone on file</span>
                  )}
                  {data.contact.emails.map((e) => (
                    <div key={e} className="text-sm text-ink">
                      {e}
                    </div>
                  ))}
                  {data.contact.dncFiltered && (
                    <p className="evidence text-xs text-muted">
                      Some numbers were withheld — National DNC scrubbed.
                    </p>
                  )}
                  <p className="mt-1 border-t border-hairline pt-2 evidence text-xs text-muted">
                    Skip-traced — confirm the number before contacting. Sandbox
                    runs show example numbers; live runs return verified contacts
                    with match confidence.
                  </p>
                </Card>
              </section>
            )}

            {/* Intelligence brief */}
            {data.brief && (
              <section>
                <SectionTitle>Intelligence brief</SectionTitle>
                <Card className="flex flex-col gap-3 p-4">
                  <BriefBlock label="Why now" text={data.brief.whyNow} />
                  <BriefBlock
                    label="Opening script"
                    text={data.brief.openingScript}
                  />
                  {data.brief.recommendedApproach && (
                    <BriefBlock
                      label="Recommended approach"
                      text={data.brief.recommendedApproach}
                    />
                  )}
                  {data.brief.riskFlags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {data.brief.riskFlags.map((r) => (
                        <Chip key={r} tone="danger">
                          {r}
                        </Chip>
                      ))}
                    </div>
                  )}
                </Card>
              </section>
            )}

            {/* Deal Architect — live math. Brass count-up flash on each figure. */}
            {data.deal && <DealArchitect deal={data.deal} />}

            {/* Outreach drafts */}
            {data.outreach && (
              <section>
                <SectionTitle>Outreach drafts</SectionTitle>
                <Card className="flex flex-col gap-3 p-4">
                  {data.outreach.directMail && (
                    <BriefBlock label="Direct mail" text={data.outreach.directMail} />
                  )}
                  {data.outreach.sms && (
                    <BriefBlock label="SMS" text={data.outreach.sms} />
                  )}
                  {data.outreach.email && (
                    <BriefBlock label="Email" text={data.outreach.email} />
                  )}
                  {data.outreach.cadence && (
                    <div className="border-t border-hairline pt-3">
                      <div className="mb-1.5 text-xs uppercase tracking-wide text-muted">
                        Suggested cadence ·{" "}
                        {humanize(data.outreach.cadence.track)}
                      </div>
                      <ol className="flex flex-col gap-1.5">
                        {data.outreach.cadence.steps.map((s) => (
                          <li key={s.step} className="flex gap-2 text-sm">
                            <span className="tnum shrink-0 text-muted">
                              Day {s.offsetDays}
                            </span>
                            <span className="shrink-0 font-medium uppercase text-ink">
                              {s.channel}
                            </span>
                            <span className="evidence text-muted">{s.purpose}</span>
                          </li>
                        ))}
                      </ol>
                      <p className="mt-2 evidence text-xs text-muted">
                        Plan only — nothing sends here. SMS bodies carry the STOP
                        opt-out; National DNC + quiet-hours gate at send time.
                      </p>
                    </div>
                  )}
                </Card>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Outcome buttons */}
      {data && (
        <footer className="border-t border-hairline bg-surfaceRaised px-5 py-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-muted">
              Record outcome
            </span>
            {acked && (
              <span className="tnum text-xs text-sage">
                {outcome.isPending ? "saving…" : `marked ${acked}`}
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {OUTCOMES.map((o) => (
              <button
                key={o.status}
                onClick={() => recordOutcome(o.status)}
                disabled={outcome.isPending}
                className={`rounded-chip border px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                  acked === o.status
                    ? "border-sage bg-goldenWash text-sage"
                    : "border-hairline bg-surface text-ink hover:bg-paper"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </footer>
      )}
    </div>
  );
}

// Heuristic: treat large magnitudes as currency, small ones (≤ 100, integers
// or simple decimals) as rates/percentages/counts. The engine owns the numbers;
// we only choose a display format.
function looksLikeMoney(key: string, value: number): boolean {
  if (/rate|percent|pct|ratio|years?|months?|points?|score|count/i.test(key)) {
    return false;
  }
  return Math.abs(value) >= 1000;
}

function looksLikeRate(key: string): boolean {
  return /rate|percent|pct/i.test(key);
}

function DealArchitect({ deal }: { deal: Deal }) {
  const entries = Object.entries(deal.math);
  return (
    <section>
      <SectionTitle>
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: tokens.brass }}
          />
          Deal Architect
        </span>
      </SectionTitle>
      <Card className="flex flex-col gap-3 border-brass/30 p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wide text-muted">
            Structure
          </span>
          <Chip tone="brass">{humanize(deal.structure)}</Chip>
        </div>

        {entries.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            {entries.map(([k, v]) => (
              <div key={k} className="flex flex-col">
                <dt className="text-[11px] uppercase tracking-wide text-muted">
                  {humanize(k)}
                </dt>
                <dd className="font-display tnum text-xl leading-none">
                  <BrassCountUp
                    value={v}
                    format={
                      looksLikeMoney(k, v)
                        ? (n) => fmtMoney(n)
                        : looksLikeRate(k)
                          ? (n) => `${n}%`
                          : undefined
                    }
                  />
                </dd>
              </div>
            ))}
          </dl>
        )}

        {deal.offerDraft && (
          <BriefBlock label="Offer draft" text={deal.offerDraft} />
        )}
        {deal.homeownerPitch && (
          <BriefBlock label="Homeowner pitch" text={deal.homeownerPitch} />
        )}
      </Card>
    </section>
  );
}

function ScorePillar({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div
      className="rounded-card border border-hairline p-3"
      style={{ background: tokens.surfaceRaised }}
    >
      <div className="text-[11px] uppercase tracking-wide text-muted">
        {label}
      </div>
      <div className="font-display tnum text-4xl leading-none" style={{ color }}>
        {Math.round(value)}
      </div>
    </div>
  );
}

function FactorRow({
  factor,
  sumWeights,
}: {
  factor: ScoreFactor;
  sumWeights: number;
}) {
  const widthPct = sumWeights > 0 ? clamp((factor.weight / sumWeights) * 100) : 0;
  return (
    <div className="py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-ink">{factor.label}</span>
        <span className="tnum text-sm text-ember">+{factor.points}</span>
      </div>
      {factor.evidence && (
        <p className="evidence mt-0.5 text-[13px] leading-snug text-muted">
          {factor.evidence}
        </p>
      )}
      <div
        className="mt-1.5 h-1 overflow-hidden rounded-full"
        style={{ background: tokens.hairline }}
      >
        <div
          className="h-full rounded-full"
          style={{ width: `${widthPct}%`, background: tokens.ember }}
        />
      </div>
    </div>
  );
}

function BriefBlock({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-muted">
        {label}
      </div>
      <p className="evidence mt-0.5 text-sm leading-snug text-ink">{text}</p>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-display mb-1.5 text-sm text-ink">{children}</h3>
  );
}
