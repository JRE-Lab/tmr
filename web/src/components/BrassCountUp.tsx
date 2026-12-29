// src/components/BrassCountUp.tsx
// Brass count-up flash, reserved strictly for live Deal Architect math figures.
// The number counts up to its target and the text briefly flashes brass before
// settling to ink, signalling a freshly-computed deal figure. Honors
// prefers-reduced-motion (snaps to the value, no flash).

import { useEffect, useRef, useState } from "react";
import { animate, motion, useAnimationControls } from "framer-motion";
import { tokens } from "../lib/format";
import { usePrefersReducedMotion } from "../lib/useReducedMotion";

interface Props {
  value: number;
  format?: (n: number) => string;
  durationMs?: number;
  className?: string;
}

export function BrassCountUp({
  value,
  format,
  durationMs = 800,
  className,
}: Props) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);
  const fromRef = useRef(0);
  const controls = useAnimationControls();

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    // brass flash: jump to brass, then ease back to ink over the count
    controls.set({ color: tokens.brass });
    controls.start({
      color: tokens.ink,
      transition: { duration: durationMs / 1000, ease: [0.22, 1, 0.36, 1] },
    });
    const c = animate(fromRef.current, value, {
      duration: durationMs / 1000,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(v),
      onComplete: () => {
        fromRef.current = value;
      },
    });
    return () => c.stop();
  }, [value, durationMs, reduced, controls]);

  const rounded = Math.round(display);
  const text = format ? format(rounded) : rounded.toLocaleString("en-US");

  return (
    <motion.span
      className={className}
      animate={controls}
      style={reduced ? { color: tokens.ink } : undefined}
      aria-label={String(value)}
    >
      {text}
    </motion.span>
  );
}
