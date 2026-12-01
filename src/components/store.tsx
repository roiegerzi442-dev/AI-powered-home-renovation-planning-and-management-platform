"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DemoRepository, emptyState } from "@/lib/repository/demo";
import { loadProperties, syncProperties } from "@/lib/repository/cloud";
import { getSupabase } from "@/lib/supabase/client";
import type { AppState, DataRepository } from "@/lib/repository/types";

export type Mode = "demo" | "cloud";
type Store = { ready: boolean; mode: Mode; syncError: string | null; state: AppState; run: <T>(fn: (r: DataRepository) => T) => T; reset: () => void };
const Ctx = createContext<Store | null>(null);
const EMPTY: AppState = { properties: [], projects: [], wizard: null, version: 1 };

function localStorageOrMemory() {
  try { return window.localStorage; } catch { /* blocked storage */ }
  const mem = new Map<string, string>();
  return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
}

/**
 * Data store. Signed-out → demo repository (localStorage, fictional data).
 * Signed-in → properties/rooms load from and sync to Supabase (RLS-protected); projects remain local to this browser for now.
 */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const repo = useRef<DemoRepository | null>(null);
  const user = useRef<string | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [state, setState] = useState<AppState>(EMPTY);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>("demo");
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    const storage = localStorageOrMemory();
    const sb = getSupabase();
    let cancelled = false;
    async function boot(userId: string | null) {
      user.current = userId;
      if (!userId || !sb) {
        repo.current = new DemoRepository(storage);
        if (!cancelled) { setMode("demo"); setSyncError(null); setState(repo.current.getState()); setReady(true); }
        return;
      }
      repo.current = new DemoRepository(storage, `renovai:user:${userId}:v1`, emptyState);
      try { repo.current.replaceProperties(await loadProperties(sb)); if (!cancelled) setSyncError(null); }
      catch (e) { if (!cancelled) setSyncError((e as Error).message); }
      if (!cancelled) { setMode("cloud"); setState(repo.current.getState()); setReady(true); }
    }
    if (!sb) { void boot(null); return () => { cancelled = true; }; }
    sb.auth.getSession().then(({ data }) => boot(data.session?.user.id ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((evt, session) => {
      if (evt === "SIGNED_IN" && session?.user.id !== user.current) { setReady(false); void boot(session?.user.id ?? null); }
      if (evt === "SIGNED_OUT") { setReady(false); void boot(null); }
    });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, []);

  const run = useCallback(<T,>(fn: (r: DataRepository) => T): T => {
    const r = repo.current;
    if (!r) throw new Error("המערכת עדיין נטענת");
    const before = r.getState().properties;
    const out = fn(r);
    const after = r.getState().properties;
    setState(r.getState());
    const sb = getSupabase(), uid = user.current;
    if (sb && uid && before !== after) {
      queue.current = queue.current.then(() => syncProperties(sb, uid, before, after)).then(() => setSyncError(null)).catch((e: Error) => setSyncError(`השמירה בענן נכשלה: ${e.message}`));
    }
    return out;
  }, []);
  const reset = useCallback(() => { if (user.current) return; repo.current?.reset(); if (repo.current) setState(repo.current.getState()); }, []);
  const value = useMemo(() => ({ ready, mode, syncError, state, run, reset }), [ready, mode, syncError, state, run, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore must be used within StoreProvider");
  return c;
}
