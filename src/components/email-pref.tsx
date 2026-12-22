"use client";
import { useEffect, useState } from "react";
import { useStore } from "./store";
import { Card, CardTitle, Notice } from "./ui";
import { getSupabase } from "@/lib/supabase/client";
import { getEmailPref, setEmailPref } from "@/lib/lifecycle-data";

/** Opt-out for notification emails. Emails never contain message text, names or amounts, only a generic line and a link. */
export function EmailPrefCard() {
  const { mode, userId } = useStore();
  const sb = getSupabase();
  const [on, setOn] = useState<boolean | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (mode === "cloud" && sb && userId) getEmailPref(sb, userId).then(setOn).catch((e: Error) => { setErr(e.message); setOn(true); }); }, [mode, sb, userId]);
  if (mode !== "cloud") return null;
  return (
    <Card><CardTitle>התראות במייל</CardTitle>
      <p className="mb-3 text-sm text-slate-600">קבלת מייל כשמתקבלת הצעת מחיר, הודעה חדשה או בקשה שמתאימה לכם, וכשהצעה אושרת או פרויקט הושלם. המייל כולל רק משפט כללי וקישור, בלי תוכן ההודעות או סכומים.</p>
      {err && <Notice tone="danger" className="mb-2">{err}</Notice>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand" checked={on !== false} disabled={on === null} onChange={async () => { try { setErr(null); await setEmailPref(sb!, userId!, !(on !== false)); setOn(!(on !== false)); } catch (e) { setErr((e as Error).message); } }} />שלחו לי התראות במייל</label>
    </Card>
  );
}
