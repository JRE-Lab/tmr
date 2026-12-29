// src/components/ScoreBars.tsx
// Paired ember (traditional) / sage (creative) score bars. The fill animates in
// with an "ink-draw" feel (scaleX 0 -> value). Colors carry meaning, so the
// traditional bar is always ember and the creative bar always sage.

import { motion } from "framer-motion";
import { clamp, tokens } from "../lib/format";
import { usePrefersReducedMotion } from "../lib/useReducedMotion";

interface BarProps {
  value: number;
  color: string;
  label: string;
  showValue?: boolean;
  height?: number;
}

function Bar({ value, color, label, showValue = true, height = 6 }: BarProps) {
  const reduced = usePrefersReducedMotion();
  const pct = clamp(value) / 100;
  return (
    <div className="flex items-center gap-2">
      <span className="w-4 text-[10px] uppercase tracking-wide text-muted">
        {label}
      </span>
      <div
        className="relative flex-1 overflow-hidden rounded-full"
        style={{ height, background: tokens.hairline }}
        role="meter"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label} ${Math.round(value)}`}
      >
        <motion.div
          className="absolute inset-y-0 left-0 origin-left rounded-full"
          style={{ width: `${pct * 100}%`, background: color }}
          initial={reduced ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      {showValue && (
        <span className="tnum w-7 text-right text-xs" style={{ color }}>
          {Math.round(value)}
        </span>
      )}
    </div>
  );
}

interface ScoreBarsProps {
  traditional: number;
  creative: number;
  showValues?: boolean;
  height?: number;
}

export function ScoreBars({
  traditional,
  creative,
  showValues = true,
  height = 6,
}: ScoreBarsProps) {
  return (
    <div className="flex w-full flex-col gap-1.5">
      <Bar
        value={traditional}
        color={tokens.ember}
        label="T"
        showValue={showValues}
        height={height}
      />
      <Bar
        value={creative}
        color={tokens.sage}
        label="C"
        showValue={showValues}
        height={height}
      />
    </div>
  );
}
