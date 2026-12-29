// src/App.tsx
// App shell: top bar + routed views (Overview, Leads) and the shared lead
// drawer, all wrapped in the selection provider so a click anywhere opens it.
// Routes cross-fade between each other (AnimatePresence keyed on the path),
// gated by prefers-reduced-motion.

import { lazy, Suspense, useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { SelectionProvider, useSelection } from "./lib/selection";
import { usePrefersReducedMotion } from "./lib/useReducedMotion";
import { UNAUTHORIZED_EVENT } from "./lib/auth";
import { TopBar } from "./components/TopBar";
import { LeadDrawer } from "./components/LeadDrawer";
import { Card, Skeleton } from "./components/ui";
import { Overview } from "./routes/Overview";
import { Movers } from "./routes/Movers";
import { Login } from "./routes/Login";

// MapLibre is large — lazy-load the Map route so it never lands in the
// dashboard's first-paint bundle.
const MapView = lazy(() => import("./routes/MapView"));

function MapFallback() {
  return (
    <Card className="overflow-hidden p-3">
      <Skeleton
        className="w-full"
        // mirror the live map height so the route swap doesn't jump
      />
      <div style={{ height: "calc(100vh - 168px)", minHeight: 420 }}>
        <Skeleton className="h-full w-full" />
      </div>
    </Card>
  );
}

function RoutedViews() {
  const location = useLocation();
  const reduced = usePrefersReducedMotion();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={reduced ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, y: -6 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      >
        <Routes location={location}>
          {/* "/" and the "/leads" alias both render the merged dashboard. */}
          <Route path="/" element={<Overview />} />
          <Route path="/leads" element={<Overview />} />
          <Route path="/movers" element={<Movers />} />
          <Route
            path="/map"
            element={
              <Suspense fallback={<MapFallback />}>
                <MapView />
              </Suspense>
            }
          />
          {/* anything else falls back to the dashboard */}
          <Route path="*" element={<Overview />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

function Shell() {
  const { selectedId, clear } = useSelection();
  return (
    <div className="min-h-full">
      <TopBar />
      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-5 sm:py-6">
        <RoutedViews />
      </main>
      <LeadDrawer leadId={selectedId} onClose={clear} />
      <footer className="mx-auto max-w-[1600px] px-4 py-6 text-xs text-muted sm:px-5">
        TMR — seller intelligence · scores are produced by the deterministic
        engine; this view only displays them.
      </footer>
    </div>
  );
}

export default function App() {
  // Reactive auth gate: the app renders normally; if any API call 401s (session
  // expired, or auth is enabled and we have no token), the API layer fires
  // UNAUTHORIZED_EVENT and we swap in the login splash. When the server has auth
  // disabled, no 401 ever fires and this never trips.
  const [loginRequired, setLoginRequired] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    const onUnauthorized = () => setLoginRequired(true);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  if (loginRequired) {
    return (
      <Login
        onSuccess={() => {
          setLoginRequired(false);
          queryClient.invalidateQueries(); // refetch everything with the new token
        }}
      />
    );
  }

  return (
    <SelectionProvider>
      <Shell />
    </SelectionProvider>
  );
}
