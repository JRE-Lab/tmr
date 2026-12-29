// src/components/ui.tsx
// Small shared UI atoms in the Cartographer idiom: survey "stamp" chips, the
// quadrant badge, contact dots, a confidence chip, and a hairline card.

import type { ReactNode } from "react";
import type { Confidence, QuadrantKey } from "../api";
import { quadrantColor, quadrantLabel, tokens } from "../lib/format";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-card border border-hairline bg-surfaceRaised shadow-stamp ${className}`}
    >
      {children}
    </div>
  );
}

export function Chip({
  children,
  tone = "neutral",
  title,
}: {
  children: ReactNode;
  tone?: "neutral" | "ember" | "sage" | "brass" | "danger";
  title?: string;
}) {
  const map: Record<string, { bg: string; fg: string; bd: string }> = {
    neutral: { bg: tokens.surface, fg: tokens.muted, bd: tokens.hairline },
    ember: { bg: tokens.distressWash, fg: tokens.ember, bd: "#E6C3A8" },
    sage: { bg: tokens.goldenWash, fg: tokens.sage, bd: "#CBD9BC" },
    brass: { bg: "#F6EED6", fg: "#8A6A1E", bd: "#E4D097" },
    danger: { bg: "#F7DAD3", fg: tokens.danger, bd: "#E5B1A6" },
  };
  const c = map[tone];
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 rounded-chip border px-1.5 py-0.5 text-[11px] font-medium leading-none"
      style={{ background: c.bg, color: c.fg, borderColor: c.bd }}
    >
      {children}
    </span>
  );
}

export function QuadrantBadge({ quadrant }: { quadrant: QuadrantKey }) {
  const toneMap: Record<
    QuadrantKey,
    "ember" | "sage" | "brass" | "neutral"
  > = {
    golden_handcuffs: "sage",
    hot_both: "brass",
    distress_retail: "ember",
    cold: "neutral",
  };
  return (
    <Chip tone={toneMap[quadrant]}>
      <span
        className="inline-block h-1.5 w-1.5 rounded-full"
        style={{ background: quadrantColor[quadrant] }}
      />
      {quadrantLabel[quadrant]}
    </Chip>
  );
}

export function ConfidenceChip({ confidence }: { confidence: Confidence }) {
  const tone =
    confidence === "high" ? "sage" : confidence === "medium" ? "brass" : "neutral";
  return (
    <Chip tone={tone as "sage" | "brass" | "neutral"} title="Data completeness confidence">
      {confidence} conf
    </Chip>
  );
}

// Two dots — phone + email — filled when the channel is available.
export function ContactDots({
  hasPhone,
  hasEmail,
}: {
  hasPhone: boolean;
  hasEmail: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1" aria-label="contact channels">
      <span
        title={hasPhone ? "Has phone" : "No phone"}
        className="inline-block h-2 w-2 rounded-full border"
        style={{
          background: hasPhone ? tokens.sage : "transparent",
          borderColor: hasPhone ? tokens.sage : tokens.hairline,
        }}
      />
      <span
        title={hasEmail ? "Has email" : "No email"}
        className="inline-block h-2 w-2 rounded-sm border"
        style={{
          background: hasEmail ? tokens.ember : "transparent",
          borderColor: hasEmail ? tokens.ember : tokens.hairline,
        }}
      />
    </span>
  );
}

export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <span
      className="inline-block animate-spin rounded-full border-2 border-current border-t-transparent"
      style={{ width: size, height: size }}
      aria-hidden
    />
  );
}

// Contactable chip — sage when reachable, neutral "no contact" otherwise. Used in
// the leads table, picks, and the drawer so the read is consistent everywhere.
export function ContactableChip({ contactable }: { contactable: boolean }) {
  return (
    <Chip
      tone={contactable ? "sage" : "neutral"}
      title={contactable ? "Has a phone or email" : "No contact channel on file"}
    >
      {contactable ? "contactable" : "no contact"}
    </Chip>
  );
}

// A shimmer skeleton block. Honors prefers-reduced-motion via the CSS reset
// (animation is disabled there) but still shows the placeholder shape.
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`skeleton rounded-chip ${className}`}
      aria-hidden
      style={{ background: tokens.hairline }}
    />
  );
}

// Centered empty / error / first-run state with an optional action.
export function StateBlock({
  tone = "muted",
  title,
  body,
  action,
}: {
  tone?: "muted" | "danger";
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center"
      role={tone === "danger" ? "alert" : undefined}
    >
      <div
        className={`font-display text-base ${
          tone === "danger" ? "text-danger" : "text-ink"
        }`}
      >
        {title}
      </div>
      {body && <p className="max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
