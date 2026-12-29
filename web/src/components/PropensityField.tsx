// src/components/PropensityField.tsx
// The signature dual-axis "Propensity Field": x = traditional (ember), y =
// creative (sage). Four quadrants washed by meaning, with the golden-handcuffs
// quadrant (low traditional, high creative) labeled. Axes draw in with an
// "ink-draw" entrance (pathLength 0 -> 1); dots are colored by quadrant and are
// clickable to open the lead drawer. Plain SVG — no map/chart lib needed.

import { useMemo } from "react";
import { motion } from "framer-motion";
import type { ScatterPoint } from "../api";
import { quadrantColor, tokens } from "../lib/format";
import { usePrefersReducedMotion } from "../lib/useReducedMotion";

interface Props {
  points: ScatterPoint[];
  onSelect: (id: string) => void;
}

// viewBox geometry (kept compact — it shares a row with the score guide)
const W = 640;
const H = 400;
const PAD = { top: 28, right: 24, bottom: 44, left: 48 };
const PLOT = {
  x: PAD.left,
  y: PAD.top,
  w: W - PAD.left - PAD.right,
  h: H - PAD.top - PAD.bottom,
};

function sx(traditional: number) {
  return PLOT.x + (traditional / 100) * PLOT.w;
}
function sy(creative: number) {
  // invert: higher creative is up
  return PLOT.y + (1 - creative / 100) * PLOT.h;
}

const midX = sx(50);
const midY = sy(50);

export function PropensityField({ points, onSelect }: Props) {
  const reduced = usePrefersReducedMotion();

  const dots = useMemo(
    () =>
      points.map((p, i) => ({
        ...p,
        cx: sx(p.traditional),
        cy: sy(p.creative),
        i,
      })),
    [points],
  );

  const drawAxis = reduced
    ? {}
    : {
        initial: { pathLength: 0 },
        animate: { pathLength: 1 },
        transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const },
      };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="Propensity Field scatter — traditional versus creative scores"
    >
      {/* Quadrant washes. Top-left = golden handcuffs (low T, high C). */}
      <rect
        x={PLOT.x}
        y={PLOT.y}
        width={midX - PLOT.x}
        height={midY - PLOT.y}
        fill={tokens.goldenWash}
      />
      <rect
        x={midX}
        y={PLOT.y}
        width={PLOT.x + PLOT.w - midX}
        height={midY - PLOT.y}
        fill="#F5EFD9"
      />
      <rect
        x={midX}
        y={midY}
        width={PLOT.x + PLOT.w - midX}
        height={PLOT.y + PLOT.h - midY}
        fill={tokens.distressWash}
      />
      <rect
        x={PLOT.x}
        y={midY}
        width={midX - PLOT.x}
        height={PLOT.y + PLOT.h - midY}
        fill="#F1ECE2"
      />

      {/* Plot frame + mid gridlines */}
      <rect
        x={PLOT.x}
        y={PLOT.y}
        width={PLOT.w}
        height={PLOT.h}
        fill="none"
        stroke={tokens.hairline}
      />
      <line
        x1={midX}
        y1={PLOT.y}
        x2={midX}
        y2={PLOT.y + PLOT.h}
        stroke={tokens.hairline}
        strokeDasharray="3 4"
      />
      <line
        x1={PLOT.x}
        y1={midY}
        x2={PLOT.x + PLOT.w}
        y2={midY}
        stroke={tokens.hairline}
        strokeDasharray="3 4"
      />

      {/* Ink-draw axes */}
      <motion.line
        x1={PLOT.x}
        y1={PLOT.y + PLOT.h}
        x2={PLOT.x + PLOT.w}
        y2={PLOT.y + PLOT.h}
        stroke={tokens.ember}
        strokeWidth={1.5}
        {...(drawAxis as object)}
      />
      <motion.line
        x1={PLOT.x}
        y1={PLOT.y + PLOT.h}
        x2={PLOT.x}
        y2={PLOT.y}
        stroke={tokens.sage}
        strokeWidth={1.5}
        {...(drawAxis as object)}
      />

      {/* Golden-handcuffs label in its quadrant */}
      <text
        x={PLOT.x + 10}
        y={PLOT.y + 18}
        fontFamily="Fraunces, serif"
        fontSize={13}
        fontStyle="italic"
        fill={tokens.sage}
      >
        Golden handcuffs
      </text>
      <text
        x={PLOT.x + 10}
        y={PLOT.y + 33}
        fontFamily="Inter, sans-serif"
        fontSize={9.5}
        fill={tokens.muted}
      >
        low traditional · high creative
      </text>

      {/* Axis titles */}
      <text
        x={PLOT.x + PLOT.w / 2}
        y={H - 10}
        textAnchor="middle"
        fontFamily="Inter, sans-serif"
        fontSize={11}
        fill={tokens.ember}
      >
        Traditional →
      </text>
      <text
        x={14}
        y={PLOT.y + PLOT.h / 2}
        textAnchor="middle"
        fontFamily="Inter, sans-serif"
        fontSize={11}
        fill={tokens.sage}
        transform={`rotate(-90 14 ${PLOT.y + PLOT.h / 2})`}
      >
        Creative →
      </text>

      {/* Axis ticks (0 / 50 / 100) */}
      {[0, 50, 100].map((t) => (
        <text
          key={`xt-${t}`}
          x={sx(t)}
          y={PLOT.y + PLOT.h + 16}
          textAnchor="middle"
          fontFamily="IBM Plex Mono, monospace"
          fontSize={9}
          fill={tokens.muted}
        >
          {t}
        </text>
      ))}
      {[0, 50, 100].map((t) => (
        <text
          key={`yt-${t}`}
          x={PLOT.x - 8}
          y={sy(t) + 3}
          textAnchor="end"
          fontFamily="IBM Plex Mono, monospace"
          fontSize={9}
          fill={tokens.muted}
        >
          {t}
        </text>
      ))}

      {/* Dots, colored by quadrant, staggered reveal, clickable */}
      {dots.map((d) => (
        <motion.circle
          key={d.propertyId}
          cx={d.cx}
          cy={d.cy}
          r={4.5}
          fill={quadrantColor[d.quadrant]}
          fillOpacity={0.82}
          stroke={tokens.surfaceRaised}
          strokeWidth={0.75}
          className="cursor-pointer"
          initial={reduced ? false : { opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{
            duration: 0.25,
            delay: reduced ? 0 : Math.min(0.6, d.i * 0.004),
            ease: [0.22, 1, 0.36, 1],
          }}
          whileHover={{ scale: 1.7 }}
          onClick={() => onSelect(d.propertyId)}
          role="button"
          aria-label={`${d.address.line1} — traditional ${d.traditional}, creative ${d.creative}`}
        >
          <title>
            {d.address.line1} · T {d.traditional} / C {d.creative}
          </title>
        </motion.circle>
      ))}
    </svg>
  );
}
