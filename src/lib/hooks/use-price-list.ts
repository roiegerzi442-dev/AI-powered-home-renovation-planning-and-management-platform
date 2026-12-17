"use client";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { loadPriceList } from "@/lib/catalog-api";
import type { PriceListItem } from "@/lib/catalog";

let cache: PriceListItem[] | null = null;

/** Real price list from Supabase. `items` is null in demo mode (no Supabase) or while loading; `error` is set if the query failed. */
export function usePriceList(enabled: boolean): { items: PriceListItem[] | null; loading: boolean; error: string } {
  const [items, setItems] = useState<PriceListItem[] | null>(cache);
  const [error, setError] = useState("");
  useEffect(() => {
    const sb = getSupabase();
    if (!enabled || !sb || cache) return;
    let live = true;
    loadPriceList(sb).then((r) => { cache = r; if (live) setItems(r); }).catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [enabled]);
  return { items: enabled ? items : null, loading: enabled && !items && !error, error };
}
