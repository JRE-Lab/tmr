// src/lib/selection.tsx
// Tiny context so Overview, Leads, and the shared drawer agree on which lead is
// selected. Clicking a scatter dot or a table row sets it; the drawer reads it.

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

interface SelectionCtx {
  selectedId: string | null;
  select: (id: string) => void;
  clear: () => void;
}

const Ctx = createContext<SelectionCtx | null>(null);

export function SelectionProvider({ children }: { children: ReactNode }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const select = useCallback((id: string) => setSelectedId(id), []);
  const clear = useCallback(() => setSelectedId(null), []);
  const value = useMemo(
    () => ({ selectedId, select, clear }),
    [selectedId, select, clear],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSelection(): SelectionCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSelection must be used within SelectionProvider");
  return ctx;
}
