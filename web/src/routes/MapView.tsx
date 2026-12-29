// src/routes/MapView.tsx
// Map tab: a full-bleed MapLibre GL view of the farm. Every lead with a
// geocoded lat/lng is plotted as a circle on a GeoJSON source + circle layer
// (one layer for 300+ points instead of DOM markers, for performance). Dots are
// COLORED BY QUADRANT (quadrantColor) and SIZED by max(traditional, creative).
// Clicking a dot opens the shared LeadDrawer via useSelection().select(id); a
// hover popup shows the address + T/C scores.
//
// Two search affordances live in a top-left card:
//   1. Free-text filter over address / zip / owner (debounced) — updates the
//      GeoJSON source in place.
//   2. "Near an address": geocode via Nominatim, fly to the point, and
//      optionally filter to leads within a chosen radius (haversine).
//
// The basemap is a free, no-API-key CARTO light raster style. Engine-as-truth
// holds: this view only *displays* lat/lng + scores the API returned.
//
// This route is lazy-loaded (see App.tsx) so MapLibre doesn't bloat the
// dashboard's first paint.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import type {
  GeoJSONSource,
  MapGeoJSONFeature,
  StyleSpecification,
} from "maplibre-gl";
import type { Feature, Point } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import type { LeadRow, QuadrantKey } from "../api";
import { useLeads } from "../hooks";
import {
  fmtAddress,
  quadrantColor,
  quadrantLabel,
  tokens,
} from "../lib/format";
import { useSelection } from "../lib/selection";
import { usePrefersReducedMotion } from "../lib/useReducedMotion";
import { Card, Skeleton, StateBlock } from "../components/ui";

// Reno, NV — the farm's anchor. Used as the initial center before fitBounds.
const RENO: [number, number] = [-119.81, 39.5];

const SOURCE_ID = "leads";
const CIRCLE_LAYER = "leads-circle";
const STROKE_LAYER = "leads-circle-stroke";

const RADII: { value: number; label: string }[] = [
  { value: 0, label: "Any distance" },
  { value: 0.5, label: "0.5 mi" },
  { value: 1, label: "1 mi" },
  { value: 2, label: "2 mi" },
  { value: 5, label: "5 mi" },
];

// Haversine great-circle distance in miles between two lat/lng points.
function haversineMiles(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const R = 3958.7613; // earth radius, miles
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

interface LeadFeatureProps {
  propertyId: string;
  quadrant: QuadrantKey;
  color: string;
  // max(traditional, creative) drives the circle radius
  weight: number;
  address: string;
  traditional: number;
  creative: number;
}

// Only leads that actually carry a geocoded position can be plotted.
function hasGeo(l: LeadRow): l is LeadRow & { lat: number; lng: number } {
  return typeof l.lat === "number" && typeof l.lng === "number";
}

function toFeature(
  l: LeadRow & { lat: number; lng: number },
): Feature<Point, LeadFeatureProps> {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [l.lng, l.lat] },
    properties: {
      propertyId: l.propertyId,
      quadrant: l.quadrant,
      color: quadrantColor[l.quadrant],
      weight: Math.max(l.traditional, l.creative),
      address: fmtAddress(l.address),
      traditional: l.traditional,
      creative: l.creative,
    },
  };
}

const CARTO_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    carto: {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
        "https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
      ],
      tileSize: 256,
      attribution: "© OpenStreetMap © CARTO",
    },
  },
  layers: [{ id: "carto", type: "raster", source: "carto" }],
};

export function MapView() {
  const { data, isLoading, isError, error, refetch } = useLeads();
  const { select } = useSelection();
  const reduced = usePrefersReducedMotion();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const styleReadyRef = useRef(false);
  const anchorMarkerRef = useRef<maplibregl.Marker | null>(null);
  // keep the latest select() / reduced flag in refs so the map's event handlers
  // (bound once, on first load) always see the current values without rebinding.
  const selectRef = useRef(select);
  const reducedRef = useRef(reduced);
  useEffect(() => {
    selectRef.current = select;
    reducedRef.current = reduced;
  }, [select, reduced]);

  // ---- search state ----
  const [text, setText] = useState("");
  const [debouncedText, setDebouncedText] = useState("");
  const [nearQuery, setNearQuery] = useState("");
  const [radius, setRadius] = useState(0);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  // the geocoded "near" anchor, used for radius filtering
  const [anchor, setAnchor] = useState<{ lat: number; lng: number } | null>(
    null,
  );

  // Debounce the free-text input so we don't rebuild the GeoJSON on every key.
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedText(text), 180);
    return () => window.clearTimeout(id);
  }, [text]);

  const plottable = useMemo(
    () => (data ?? []).filter(hasGeo),
    [data],
  );

  // The filtered set of features that the GeoJSON source should show.
  const features = useMemo(() => {
    const needle = debouncedText.trim().toLowerCase();
    let rows = plottable;
    if (needle) {
      rows = rows.filter(
        (l) =>
          fmtAddress(l.address).toLowerCase().includes(needle) ||
          l.address.zip.toLowerCase().includes(needle) ||
          l.owner.toLowerCase().includes(needle),
      );
    }
    if (anchor && radius > 0) {
      rows = rows.filter(
        (l) =>
          haversineMiles(anchor.lat, anchor.lng, l.lat, l.lng) <= radius,
      );
    }
    return rows.map(toFeature);
  }, [plottable, debouncedText, anchor, radius]);

  // Mirror the current feature set into a ref so the map's one-time "load"
  // handler can paint the initial data without depending on `features`.
  const featuresRef = useRef(features);
  useEffect(() => {
    featuresRef.current = features;
  }, [features]);

  // ---- initialize the map exactly once ----
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: CARTO_STYLE,
      center: RENO,
      zoom: 11,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: "tmr-map-popup",
    });
    popupRef.current = popup;

    map.on("load", () => {
      map.addSource(SOURCE_ID, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // Hairline stroke ring first, fill circle on top — gives the dots a clean
      // edge against the busy basemap.
      map.addLayer({
        id: STROKE_LAYER,
        type: "circle",
        source: SOURCE_ID,
        paint: {
          "circle-radius": ["+", radiusExpr(), 2],
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-width": 1,
          "circle-stroke-color": tokens.surfaceRaised,
        },
      });
      map.addLayer({
        id: CIRCLE_LAYER,
        type: "circle",
        source: SOURCE_ID,
        paint: {
          "circle-radius": radiusExpr(),
          "circle-color": ["get", "color"],
          "circle-opacity": 0.85,
          "circle-stroke-width": 1.25,
          "circle-stroke-color": "rgba(33,28,22,0.35)",
        },
      });

      styleReadyRef.current = true;
      // push whatever features are ready now (initial paint)
      const src0 = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
      src0?.setData({
        type: "FeatureCollection",
        features: featuresRef.current,
      });

      const onEnter = (
        e: maplibregl.MapMouseEvent & { features?: MapGeoJSONFeature[] },
      ) => {
        map.getCanvas().style.cursor = "pointer";
        const f = e.features?.[0];
        if (!f) return;
        const p = f.properties as unknown as LeadFeatureProps;
        const coords = (f.geometry as Point).coordinates.slice() as [
          number,
          number,
        ];
        popup
          .setLngLat(coords)
          .setHTML(
            `<div class="tmr-pop">
               <div class="tmr-pop-addr">${escapeHtml(p.address)}</div>
               <div class="tmr-pop-scores">
                 <span style="color:${tokens.ember}">T ${p.traditional}</span>
                 <span style="color:${tokens.sage}">C ${p.creative}</span>
                 <span class="tmr-pop-quad">${quadrantLabel[p.quadrant]}</span>
               </div>
             </div>`,
          )
          .addTo(map);
      };
      const onLeave = () => {
        map.getCanvas().style.cursor = "";
        popup.remove();
      };
      const onClick = (
        e: maplibregl.MapMouseEvent & { features?: MapGeoJSONFeature[] },
      ) => {
        const f = e.features?.[0];
        if (!f) return;
        const p = f.properties as unknown as LeadFeatureProps;
        if (p.propertyId) selectRef.current(p.propertyId);
      };

      map.on("mouseenter", CIRCLE_LAYER, onEnter);
      map.on("mousemove", CIRCLE_LAYER, onEnter);
      map.on("mouseleave", CIRCLE_LAYER, onLeave);
      map.on("click", CIRCLE_LAYER, onClick);
    });

    return () => {
      // Null the refs FIRST so a throw from map.remove() (which can happen if the
      // style is still mid-load, e.g. under React 18 StrictMode's mount→unmount→
      // mount cycle) can't leave a stale, dead map in mapRef and block the next
      // mount from re-initializing. Tear-down is best-effort.
      styleReadyRef.current = false;
      mapRef.current = null;
      popupRef.current = null;
      try {
        popup.remove();
      } catch {
        /* popup may already be detached */
      }
      try {
        map.remove();
      } catch {
        /* map may still be loading; ignore */
      }
    };
  }, []);

  // Push the filtered feature set into the live source whenever it changes
  // (once the style/source exist). The initial paint is handled in the "load"
  // handler above; this keeps it in sync on every filter/search change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const src = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    src?.setData({ type: "FeatureCollection", features });
  }, [features]);

  // Fit bounds to the full plottable set once it first arrives (not on every
  // text filter — that would yank the viewport around as you type).
  const fittedRef = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fittedRef.current || plottable.length === 0) return;
    const fit = () => {
      const b = new maplibregl.LngLatBounds();
      plottable.forEach((l) => b.extend([l.lng, l.lat]));
      map.fitBounds(b, {
        padding: 64,
        maxZoom: 14,
        animate: !reducedRef.current,
      });
      fittedRef.current = true;
    };
    if (styleReadyRef.current) fit();
    else map.once("load", fit);
  }, [plottable]);

  // ---- "near an address" geocode via Nominatim ----
  const geocode = useCallback(async () => {
    const q = nearQuery.trim();
    if (!q) {
      setGeoMsg("Type an address or place to search near.");
      return;
    }
    setGeoBusy(true);
    setGeoMsg(null);
    try {
      const url =
        "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" +
        encodeURIComponent(q);
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`geocoder ${res.status}`);
      const hits = (await res.json()) as Array<{ lat: string; lon: string; display_name?: string }>;
      if (!hits.length) {
        setGeoMsg(`No match for “${q}”.`);
        setAnchor(null);
        return;
      }
      const lat = parseFloat(hits[0].lat);
      const lng = parseFloat(hits[0].lon);
      if (Number.isNaN(lat) || Number.isNaN(lng)) {
        setGeoMsg("Geocoder returned an unusable result.");
        return;
      }
      setAnchor({ lat, lng });
      const map = mapRef.current;
      if (map) {
        const opts = { center: [lng, lat] as [number, number], zoom: Math.max(map.getZoom(), 13) };
        if (reducedRef.current) map.jumpTo(opts);
        else map.flyTo({ ...opts, speed: 1.2, essential: true });
        // a transient marker at the geocoded anchor
        if (anchorMarkerRef.current) anchorMarkerRef.current.remove();
        anchorMarkerRef.current = new maplibregl.Marker({ color: tokens.danger })
          .setLngLat([lng, lat])
          .addTo(map);
      }
      setGeoMsg(
        radius > 0
          ? `Showing leads within ${radius} mi of the match.`
          : "Centered on the match. Pick a radius to filter.",
      );
    } catch (err) {
      setGeoMsg(
        "Couldn't reach the geocoder. Check your connection and try again.",
      );
      // leave the anchor as-is; non-fatal
      void err;
    } finally {
      setGeoBusy(false);
    }
  }, [nearQuery, radius]);

  const clearNear = useCallback(() => {
    setNearQuery("");
    setAnchor(null);
    setRadius(0);
    setGeoMsg(null);
    if (anchorMarkerRef.current) {
      anchorMarkerRef.current.remove();
      anchorMarkerRef.current = null;
    }
  }, []);

  if (isLoading) return <MapSkeleton />;

  if (isError || !data) {
    return (
      <Card className="overflow-hidden">
        <StateBlock
          tone="danger"
          title="Couldn’t load the map"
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

  const shown = features.length;
  const totalGeo = plottable.length;
  const ungeocoded = data.length - totalGeo;

  return (
    <div className="relative">
      {/* Full-bleed map: fills the viewport below the top bar. */}
      <div
        ref={containerRef}
        className="w-full overflow-hidden rounded-card border border-hairline bg-surface shadow-stamp"
        style={{ height: "calc(100vh - 168px)", minHeight: 420 }}
        aria-label="Farm map"
      />

      {/* Search card — top-left, stacks on mobile. */}
      <Card className="absolute left-3 top-3 z-10 w-[min(92vw,320px)] p-3">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-sm text-ink">Search the farm</h2>
          <span className="tnum text-[11px] text-muted">
            {shown}/{totalGeo}
          </span>
        </div>

        {/* free-text filter */}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Filter address, ZIP, owner…"
          className="w-full rounded-chip border border-hairline bg-surface px-3 py-1.5 text-sm text-ink outline-none placeholder:text-muted focus:border-ember/40"
        />

        {/* near-an-address */}
        <div className="mt-2 border-t border-hairline pt-2">
          <label className="mb-1 block text-[11px] uppercase tracking-wide text-muted">
            Near an address
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={nearQuery}
              onChange={(e) => setNearQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void geocode();
              }}
              placeholder="e.g. 500 N Virginia St, Reno"
              className="w-full min-w-0 flex-1 rounded-chip border border-hairline bg-surface px-3 py-1.5 text-sm text-ink outline-none placeholder:text-muted focus:border-ember/40"
            />
            <button
              onClick={() => void geocode()}
              disabled={geoBusy}
              className="shrink-0 rounded-chip bg-ember px-3 py-1.5 text-sm font-semibold text-white shadow-stamp transition-all hover:brightness-95 disabled:opacity-70"
            >
              {geoBusy ? "…" : "Go"}
            </button>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <select
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="rounded-chip border border-hairline bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-ember/40"
              aria-label="Radius"
            >
              {RADII.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            {(anchor || nearQuery) && (
              <button
                onClick={clearNear}
                className="rounded-chip border border-hairline bg-surface px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-paper hover:text-ink"
              >
                Clear
              </button>
            )}
          </div>

          {geoMsg && (
            <p className="evidence mt-2 text-[12px] leading-snug text-muted">
              {geoMsg}
            </p>
          )}
          {ungeocoded > 0 && (
            <p className="mt-2 text-[11px] text-muted">
              {ungeocoded} lead{ungeocoded === 1 ? "" : "s"} not yet geocoded.
            </p>
          )}
        </div>
      </Card>

      {/* Legend — bottom-left corner card. */}
      <Card className="absolute bottom-3 left-3 z-10 p-2.5">
        <div className="mb-1.5 text-[10px] uppercase tracking-wide text-muted">
          Quadrant
        </div>
        <ul className="flex flex-col gap-1">
          {(Object.keys(quadrantLabel) as QuadrantKey[]).map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border"
                style={{
                  background: quadrantColor[k],
                  borderColor: "rgba(33,28,22,0.35)",
                }}
              />
              <span className="text-[12px] text-ink">{quadrantLabel[k]}</span>
            </li>
          ))}
        </ul>
      </Card>

      {/* Empty overlay when nothing is plottable at all. */}
      {totalGeo === 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <Card className="pointer-events-auto max-w-sm p-5 text-center">
            <div className="font-display text-base text-ink">
              No geocoded leads to map
            </div>
            <p className="mt-1 text-sm text-muted">
              Run the farm — once leads carry coordinates they’ll appear here.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}

// circle-radius driven by max(traditional, creative): a data-driven linear ramp
// from ~5px (score 0) to ~13px (score 100), so hotter leads read bigger.
function radiusExpr(): maplibregl.ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["get", "weight"],
    0,
    5,
    100,
    13,
  ];
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function MapSkeleton() {
  return (
    <div className="relative">
      <div
        className="w-full overflow-hidden rounded-card border border-hairline"
        style={{ height: "calc(100vh - 168px)", minHeight: 420 }}
      >
        <Skeleton className="h-full w-full" />
      </div>
      <Card className="absolute left-3 top-3 w-[min(92vw,320px)] p-3">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="mt-2 h-8 w-full" />
        <Skeleton className="mt-2 h-8 w-full" />
      </Card>
    </div>
  );
}

export default MapView;
