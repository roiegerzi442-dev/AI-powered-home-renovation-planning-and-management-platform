"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DemoRepository } from "@/lib/repository/demo";
import type { AppState, DataRepository } from "@/lib/repository/types";

type Store = { ready: boolean; state: AppState; run: <T>(fn: (r: DataRepository) => T) => T; reset: () => void };
const Ctx = createContext<Store | null>(null);
const EMPTY: AppState = { properties: [], projects: [], wizard: null, version: 1 };

/** Demo data store (localStorage). The UI talks to DataRepository only, so a Supabase repository can replace it in Phase 2. */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const repo = useRef<DemoRepository | null>(null);
  const [state, setState] = useState<AppState>(EMPTY);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let storage: Storage | null = null;
    try { storage = window.localStorage; } catch { storage = null; }
    const mem = new Map<string, string>();
    repo.current = new DemoRepository(storage ?? { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) });
    setState(repo.current.getState());
    setReady(true);
  }, []);
  const run = useCallback(<T,>(fn: (r: DataRepository) => T): T => {
    if (!repo.current) throw new Error("המערכת עדיין נטענת");
    const out = fn(repo.current);
    setState(repo.current.getState());
    return out;
  }, []);
  const reset = useCallback(() => { repo.current?.reset(); if (repo.current) setState(repo.current.getState()); }, []);
  const value = useMemo(() => ({ ready, state, run, reset }), [ready, state, run, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore must be used within StoreProvider");
  return c;
}
