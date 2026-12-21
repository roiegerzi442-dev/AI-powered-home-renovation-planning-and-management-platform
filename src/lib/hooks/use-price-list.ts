"use client";
import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { loadPriceList } from "@/lib/catalog-api";
import type { PriceListItem } from "@/lib/catalog";

let cache: PriceListItem[] | null = null;

/** Real price list from Supabase. `items` is null in demo mode (no Supabase) or while loading; `error` is set if the query failed. */
export function usePriceList(enabled: boolean) {
  const [items, setItems] = useState<PriceListItem[] | null>(cache);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setError(""); setAttempt((n) => n + 1); }, []);
  useEffect(() => {
    if (!enabled) return;
    const sb = getSupabase();
    let live = true;
    const request = cache ? Promise.resolve(cache) : sb ? loadPriceList(sb) : Promise.reject(new Error("החיבור למחירון אינו מוגדר"));
    request.then((rows) => {
      if (!rows.length) throw new Error("המחירון ריק");
      cache = rows;
      if (live) setItems(rows);
    }).catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [enabled, attempt]);
  return { items: enabled ? items : null, loading: enabled && !items && !error, error, retry };
}
