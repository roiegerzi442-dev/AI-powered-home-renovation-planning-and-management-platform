"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DemoRepository, emptyState } from "@/lib/repository/demo";
import { loadProjects, loadProperties, syncProjects, syncProperties } from "@/lib/repository/cloud";
import { getSupabase } from "@/lib/supabase/client";
import type { AppState, DataRepository } from "@/lib/repository/types";

export type Mode = "demo" | "cloud";
type Store = { ready: boolean; mode: Mode; userId: string | null; syncError: string | null; state: AppState; run: <T>(fn: (r: DataRepository) => T) => T; reset: () => void };
const Ctx = createContext<Store | null>(null);
const EMPTY: AppState = { properties: [], projects: [], wizard: null, version: 1 };

function localStorageOrMemory() {
  try { return window.localStorage; } catch { /* blocked storage */ }
  const mem = new Map<string, string>();
  return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
}

/**
 * Data store. Signed-out → demo repository (localStorage, fictional data).
 * Signed-in → properties, rooms, projects, BOQ, quotes, change orders and payments load from and sync to Supabase (RLS-protected). Photos stay local for now.
 */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const repo = useRef<DemoRepository | null>(null);
  const user = useRef<string | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [state, setState] = useState<AppState>(EMPTY);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>("demo");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const storage = localStorageOrMemory();
    const sb = getSupabase();
    let cancelled = false;
    async function boot(userId: string | null) {
      user.current = userId;
      setUserId(userId);
      if (!userId || !sb) {
        repo.current = new DemoRepository(storage);
        if (!cancelled) { setMode("demo"); setSyncError(null); setState(repo.current.getState()); setReady(true); }
        return;
      }
      repo.current = new DemoRepository(storage, `renovai:user:${userId}:v1`, emptyState);
      try {
        const props = await loadProperties(sb);
        repo.current.replaceProperties(props);
        const cloud = await loadProjects(sb, props);
        const local = repo.current.getState().projects;
        // keep browser-only extras (photos, analysis) for projects that exist in the cloud; upload local-only projects whose property exists
        const merged = cloud.map((c) => { const l = local.find((x) => x.id === c.id); return l ? { ...c, photos: l.photos, photoAnalysis: l.photoAnalysis } : c; });
        const localOnly = local.filter((l) => !cloud.some((c) => c.id === l.id) && props.some((p) => p.id === l.propertyId));
        repo.current.replaceProjects([...merged, ...localOnly]);
        if (localOnly.length) queue.current = queue.current.then(() => syncProjects(sb, userId, [], localOnly)).catch((e: Error) => setSyncError(`העלאת פרויקטים מקומיים נכשלה: ${e.message}`));
        if (!cancelled) setSyncError(null);
      }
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
    const before = r.getState().properties, beforeP = r.getState().projects;
    const out = fn(r);
    const after = r.getState().properties, afterP = r.getState().projects;
    setState(r.getState());
    const sb = getSupabase(), uid = user.current;
    if (sb && uid && (before !== after || beforeP !== afterP)) {
      queue.current = queue.current.then(() => syncProperties(sb, uid, before, after)).then(() => syncProjects(sb, uid, beforeP, afterP)).then(() => setSyncError(null)).catch((e: Error) => setSyncError(`השמירה בענן נכשלה: ${e.message}`));
    }
    return out;
  }, []);
  const reset = useCallback(() => { if (user.current) return; repo.current?.reset(); if (repo.current) setState(repo.current.getState()); }, []);
  const value = useMemo(() => ({ ready, mode, userId, syncError, state, run, reset }), [ready, mode, userId, syncError, state, run, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore must be used within StoreProvider");
  return c;
}
