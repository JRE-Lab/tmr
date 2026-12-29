// src/components/Odometer.tsx
// Animated number counter for KPI band. Counts up from 0 to the target on mount
// / value change using framer-motion's animate(). Respects reduced motion.

import { useEffect, useRef, useState } from "react";
import { animate } from "framer-motion";
import { usePrefersReducedMotion } from "../lib/useReducedMotion";

interface OdometerProps {
  value: number;
  /** Optional formatter, e.g. for $ — defaults to integer with thousands. */
  format?: (n: number) => string;
  durationMs?: number;
  className?: string;
}

export function Odometer({
  value,
  format,
  durationMs = 900,
  className,
}: OdometerProps) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);
  const fromRef = useRef(0);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    const controls = animate(fromRef.current, value, {
      duration: durationMs / 1000,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(v),
      onComplete: () => {
        fromRef.current = value;
      },
    });
    return () => controls.stop();
  }, [value, durationMs, reduced]);

  const rounded = Math.round(display);
  const text = format ? format(rounded) : rounded.toLocaleString("en-US");

  return (
    <span className={className} aria-label={String(value)}>
      {text}
    </span>
  );
}
