import type { SupabaseClient } from "@supabase/supabase-js";
import type { Observation } from "./observations";

const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };
export type PriceStat = { category: string; region: string; finish: string | null; observations: number; contributors: number; p25_agorot: number; median_agorot: number; p75_agorot: number };

export async function getPricingConsent(sb: SupabaseClient, uid: string): Promise<boolean> {
  const { data, error } = await sb.from("user_consents").select("granted").eq("user_id", uid).eq("kind", "aggregate_pricing").order("created_at", { ascending: false }).limit(1);
  fail("טעינת הסכמה", error);
  return data?.[0]?.granted === true;
}
export async function setPricingConsent(sb: SupabaseClient, granted: boolean) { fail("עדכון הסכמה", (await sb.rpc("set_pricing_consent", { p_granted: granted })).error); }
export async function contributeObservations(sb: SupabaseClient, invoiceId: string, rows: Observation[]): Promise<number> {
  if (!rows.length) return 0;
  const { data, error } = await sb.rpc("contribute_price_observations", { p_invoice_id: invoiceId, p_rows: rows });
  fail("שיתוף נתונים אנונימיים", error);
  return (data as number) ?? 0;
}
export async function fetchPriceStats(sb: SupabaseClient): Promise<PriceStat[]> {
  const { data, error } = await sb.rpc("price_stats", { p_category: null });
  fail("טעינת נתוני עסקאות", error);
  return ((data ?? []) as PriceStat[]).map((r) => ({ ...r, observations: Number(r.observations), contributors: Number(r.contributors), p25_agorot: Number(r.p25_agorot), median_agorot: Number(r.median_agorot), p75_agorot: Number(r.p75_agorot) }));
}
