"use client";
import { useEffect, useState } from "react";
import { Card, CardTitle, TableWrap, Td, Th } from "./ui";
import { getSupabase } from "@/lib/supabase/client";
import { fetchPriceStats, type PriceStat } from "@/lib/pricing-data";
import { formatILS } from "@/lib/money";
import { FINISH_LABEL, type FinishLevel } from "@/lib/schemas";

const KEY_LABEL: Record<string, string> = { demolition: "הריסה ופירוק", waste_removal: "פינוי פסולת", waterproofing: "איטום", plumbing: "אינסטלציה", electrical: "חשמל", wall_tiling: "חיפוי קירות", floor_tiling: "ריצוף", vanity: "ארון/נגרות", fixtures: "כלים סניטריים", ceiling_paint: "צבע וטיח" };

/** Aggregated, anonymised transaction prices shared by opted-in users. Only groups with >=5 distinct contributors are returned by the server. */
export function TransactionStats() {
  const [rows, setRows] = useState<PriceStat[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { const sb = getSupabase(); if (sb) fetchPriceStats(sb).then(setRows).catch((e: Error) => setErr(e.message)); }, []);
  if (err) return null; // the feature may not be enabled on this database yet
  return (
    <Card className="mt-6"><CardTitle>נתוני עסקאות אנונימיים</CardTitle>
      <p className="mb-3 text-xs text-slate-500">מחירים שאושרו בחשבוניות על ידי משתמשים שהסכימו לשתף, ללא מע״מ ומעוגלים. מוצג רק כשיש לפחות 5 משתפים שונים בקבוצה. אינם מחירי שוק מאומתים.</p>
      {rows === null ? <p role="status" className="text-sm">טוען…</p> : rows.length === 0 ? <p className="text-sm text-slate-500">עדיין אין מספיק נתונים להצגה.</p> : (
        <TableWrap><thead><tr><Th>קטגוריה</Th><Th>אזור</Th><Th>גימור</Th><Th>חציון</Th><Th>טווח (25%–75%)</Th><Th>דגימות</Th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><Td>{KEY_LABEL[r.category] ?? r.category}</Td><Td>{r.region}</Td><Td>{r.finish ? FINISH_LABEL[r.finish as FinishLevel] ?? r.finish : "—"}</Td><Td>{formatILS(r.median_agorot)}</Td><Td>{formatILS(r.p25_agorot)} – {formatILS(r.p75_agorot)}</Td><Td>{r.observations}</Td></tr>)}</tbody></TableWrap>)}
    </Card>
  );
}
