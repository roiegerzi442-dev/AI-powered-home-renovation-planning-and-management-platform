import type { SupabaseClient } from "@supabase/supabase-js";
import { priceFromRow, professionalFromRow, safeSearch, type PriceListItem, type PriceRow, type Professional, type ProfessionalRow } from "./catalog";

const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };

export async function loadPriceList(sb: SupabaseClient): Promise<PriceListItem[]> {
  const { data, error } = await sb.from("price_list_items").select("*").order("id").range(0, 4999);
  fail("טעינת מחירון", error);
  return ((data ?? []) as PriceRow[]).map(priceFromRow);
}

export const PROFESSIONALS_PAGE = 50;
export type ProfessionalFilter = { search: string; trade: string; origin: "" | "listed" | "registry"; city: string; page: number };

export async function loadProfessionals(sb: SupabaseClient, f: ProfessionalFilter): Promise<{ rows: Professional[]; total: number }> {
  let q = sb.from("professionals").select("*", { count: "exact" });
  const s = safeSearch(f.search), c = safeSearch(f.city);
  if (s) q = q.or(`name.ilike.%${s}%,work_types.ilike.%${s}%`);
  if (c) q = q.or(`registry_city.ilike.%${c}%,service_area.ilike.%${c}%`);
  if (f.trade) q = q.eq("trade", f.trade);
  if (f.origin) q = q.eq("origin", f.origin);
  // business listings (with phone) first, then alphabetical — never ordered by price or payment
  const from = f.page * PROFESSIONALS_PAGE;
  const { data, count, error } = await q.order("origin", { ascending: true }).order("name").range(from, from + PROFESSIONALS_PAGE - 1);
  fail("טעינת בעלי מקצוע", error);
  return { rows: ((data ?? []) as ProfessionalRow[]).map(professionalFromRow), total: count ?? 0 };
}

export async function loadTrades(sb: SupabaseClient): Promise<string[]> {
  const { data, error } = await sb.rpc("professional_trades");
  fail("טעינת תחומים", error);
  return ((data ?? []) as { trade: string }[]).map((r) => r.trade);
}
