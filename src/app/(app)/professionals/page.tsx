"use client";
import { useEffect, useState } from "react";
import { Phone } from "lucide-react";
import { useStore } from "@/components/store";
import { Badge, Button, Card, Input, Notice, PageHeader, Select, TableWrap, Td, Th } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { loadProfessionals, loadTrades, PROFESSIONALS_PAGE, type ProfessionalFilter } from "@/lib/catalog-api";
import { PROFESSIONAL_ORIGIN_LABEL, PROFESSIONALS_DISCLAIMER, phoneHref, type Professional } from "@/lib/catalog";

const EMPTY: ProfessionalFilter = { search: "", trade: "", origin: "", city: "", page: 0 };

export default function ProfessionalsPage() {
  const { mode } = useStore();
  const sb = mode === "cloud" ? getSupabase() : null;
  const [f, setF] = useState<ProfessionalFilter>(EMPTY);
  const [debounced, setDebounced] = useState<ProfessionalFilter>(EMPTY);
  const [trades, setTrades] = useState<string[]>([]);
  const [data, setData] = useState<{ rows: Professional[]; total: number } | null>(null);
  const [error, setError] = useState("");
  const [doneKey, setDoneKey] = useState("");
  const key = JSON.stringify(debounced);
  const loading = !!sb && doneKey !== key && !error;

  useEffect(() => { const t = setTimeout(() => setDebounced(f), 300); return () => clearTimeout(t); }, [f]);
  useEffect(() => { if (sb) loadTrades(sb).then(setTrades).catch((e: Error) => setError(e.message)); }, [sb]);
  useEffect(() => {
    if (!sb) return;
    let live = true;
    loadProfessionals(sb, debounced).then((r) => { if (live) { setData(r); setError(""); setDoneKey(key); } }).catch((e: Error) => { if (live) { setError(e.message); setDoneKey(key); } });
    return () => { live = false; };
  }, [sb, debounced, key]);

  const set = (p: Partial<ProfessionalFilter>) => setF((x) => ({ ...x, page: 0, ...p }));
  const pages = data ? Math.max(1, Math.ceil(data.total / PROFESSIONALS_PAGE)) : 1;

  return (
    <>
      <PageHeader title="בעלי מקצוע" subtitle="מדריך בעלי מקצוע וקבלנים רשומים" />
      <Notice tone="warning" title="מידע לא מאומת – לא המלצה" className="mb-4">{PROFESSIONALS_DISCLAIMER}</Notice>
      {!sb && <Notice tone="info" title="זמין במצב מחובר בלבד" className="mb-4">מדריך בעלי המקצוע נטען מ-Supabase. התחברו לחשבון כדי לצפות בו (במצב הדגמה אין נתונים).</Notice>}
      {sb && <>
        <Card className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input aria-label="חיפוש" placeholder="שם עסק או סוג עבודה…" value={f.search} onChange={(e) => set({ search: e.target.value })} />
          <Select aria-label="תחום" value={f.trade} onChange={(e) => set({ trade: e.target.value })}><option value="">כל התחומים</option>{trades.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
          <Input aria-label="יישוב / אזור" placeholder="יישוב או אזור…" value={f.city} onChange={(e) => set({ city: e.target.value })} />
          <Select aria-label="סוג רשומה" value={f.origin} onChange={(e) => set({ origin: e.target.value as ProfessionalFilter["origin"] })}><option value="">כל הרשומות</option><option value="listed">פרסום עסקי (עם טלפון)</option><option value="registry">פנקס הקבלנים</option></Select>
        </Card>
        {error && <Notice tone="danger" title="שגיאה בטעינה" className="mb-4">{error}. ייתכן שהמיגרציות 0007–0009 טרם הורצו ב-Supabase.</Notice>}
        <p className="mb-2 text-sm text-slate-500" aria-live="polite">{loading ? "טוען…" : data ? `${data.total.toLocaleString("he-IL")} תוצאות` : ""}</p>
        <TableWrap><table className="w-full min-w-[820px] bg-surface" data-testid="pros-table"><thead><tr><Th>שם</Th><Th>תחום</Th><Th>עבודות</Th><Th>טלפון</Th><Th>אזור / יישוב</Th><Th>מקור</Th></tr></thead>
          <tbody>{data?.rows.map((p) => { const href = phoneHref(p.phone); return (
            <tr key={p.id}><Td className="font-semibold">{p.name}</Td><Td>{p.trade}</Td><Td className="text-xs">{p.workTypes || "—"}</Td>
              <Td>{p.phone ? (href ? <a href={href} className="inline-flex items-center gap-1 underline"><Phone className="h-3.5 w-3.5" aria-hidden /><span className="num" dir="ltr">{p.phone}</span></a> : p.phone) : "—"}</Td>
              <Td className="text-xs">{p.serviceArea || p.registryCity || "—"}</Td>
              <Td className="text-xs"><Badge tone="warning">{PROFESSIONAL_ORIGIN_LABEL[p.origin]}</Badge>{p.sourceUrl && <> <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">מקור</a></>}</Td></tr>); })}</tbody></table></TableWrap>
        {data && !data.rows.length && <p className="p-6 text-center text-sm text-slate-500">לא נמצאו תוצאות</p>}
        <div className="mt-3 flex items-center justify-center gap-3"><Button variant="secondary" disabled={f.page === 0} onClick={() => setF({ ...f, page: f.page - 1 })}>הקודם</Button><span className="text-sm">עמוד {f.page + 1} מתוך {pages.toLocaleString("he-IL")}</span><Button variant="secondary" disabled={f.page + 1 >= pages} onClick={() => setF({ ...f, page: f.page + 1 })}>הבא</Button></div>
      </>}
    </>
  );
}
