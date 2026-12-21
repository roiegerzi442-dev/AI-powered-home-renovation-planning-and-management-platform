"use client";
import { useEffect, useState } from "react";
import { useStore } from "./store";
import { Card, CardTitle, Notice } from "./ui";
import { getSupabase } from "@/lib/supabase/client";
import { getPricingConsent, setPricingConsent } from "@/lib/pricing-data";

/** Opt-in (default OFF) sharing of anonymised price data. Withdrawing erases previously shared rows. Cloud accounts only. */
export function PricingConsentCard() {
  const { mode, userId } = useStore();
  const sb = getSupabase();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (mode === "cloud" && sb && userId) getPricingConsent(sb, userId).then(setOn).catch((e: Error) => { setErr(e.message); setOn(false); }); }, [mode, sb, userId]);
  if (mode !== "cloud") return null;
  async function toggle() {
    if (!sb || on === null || busy) return;
    setBusy(true); setErr(null);
    try { await setPricingConsent(sb, !on); setOn(!on); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Card><CardTitle>שיתוף נתוני מחירים אנונימיים (אופציונלי)</CardTitle>
      <p className="mb-3 text-sm text-slate-600">אם תסכימו, בעת אישור חשבונית יישמרו נתונים אנונימיים בלבד: קטגוריית עבודה, אזור כללי (לא עיר או כתובת), רמת גימור, טווח שטח, חודש וסכום מעוגל ל-10 ₪ ללא מע״מ. לא נשמרים שם, כתובת, תיאור חופשי, קבלן או פרויקט. נתון מוצג לאחרים רק כשקבוצה כוללת לפחות 5 משתפים שונים.</p>
      {err && <Notice tone="danger" className="mb-2">{err}</Notice>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand" checked={on === true} disabled={on === null || busy} onChange={toggle} />אני מסכים/ה לשתף נתוני מחירים אנונימיים</label>
      <p className="mt-2 text-xs text-slate-500">ביטול ההסכמה מוחק גם את הנתונים ששיתפתם בעבר. ברירת המחדל היא ללא שיתוף.</p>
    </Card>
  );
}
