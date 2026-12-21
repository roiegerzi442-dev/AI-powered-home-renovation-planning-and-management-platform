import { DEFAULT_VAT_RATE } from "./money";
import { CITY_REGIONS } from "./cities";
import type { InvoiceLine } from "./invoice";

/**
 * Anonymised price observations, built ONLY from lines the user confirmed AND only when the user opted in.
 * No description text, name, address, city, project or property identifier ever leaves: just category, coarse region, finish,
 * area band, month and an amount excl. VAT rounded to 10 ILS. Lines that match no contract/BOQ category are dropped.
 */
export type Observation = { category: string; region: string; finish: string | null; sqm_band: string; observed_month: string; amount_agorot: number };

export const regionOf = (city: string): string => Object.entries(CITY_REGIONS).find(([, cities]) => cities.includes(city.trim()))?.[0] ?? "אחר";
export const sqmBand = (sqm: number): string => (sqm < 20 ? "עד 20" : sqm < 50 ? "20-50" : sqm < 100 ? "50-100" : "100+");
const ROUND = 1000; // 10 ILS in agorot

export function buildObservations(p: { lines: InvoiceLine[]; vatIncluded: boolean; city: string; finish: string | null; totalSqm: number; date: Date; rate?: number }): Observation[] {
  const rate = p.rate ?? DEFAULT_VAT_RATE;
  const month = `${p.date.getUTCFullYear()}-${String(p.date.getUTCMonth() + 1).padStart(2, "0")}-01`;
  const byCat = new Map<string, number>();
  for (const l of p.lines) if (l.boqKey && l.amountAgorot > 0) byCat.set(l.boqKey, (byCat.get(l.boqKey) ?? 0) + l.amountAgorot);
  const out: Observation[] = [];
  for (const [category, amt] of byCat) {
    const net = Math.round((p.vatIncluded ? amt / (1 + rate) : amt) / ROUND) * ROUND;
    if (net < 10_000 || net > 500_000_000) continue;
    out.push({ category, region: regionOf(p.city), finish: p.finish, sqm_band: sqmBand(p.totalSqm), observed_month: month, amount_agorot: net });
  }
  return out;
}
