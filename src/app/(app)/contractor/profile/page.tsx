"use client";
import { useEffect, useState } from "react";
import { RoleGate } from "@/components/role-gate";
import { useStore } from "@/components/store";
import { Badge, Button, Card, Field, Input, Notice, PageHeader, Spinner, Textarea } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { getContractor, saveContractor, type Contractor } from "@/lib/marketplace";
import { DocumentsManager, PortfolioManager, ReviewList } from "@/components/contractor-extras";
import { CityPicker } from "@/components/city-picker";
import { WORK_CATEGORIES, WORK_LABEL } from "@/lib/schemas";

const CATS = WORK_CATEGORIES.filter((c) => c !== "complete");

function Form() {
  const { userId } = useStore();
  const sb = getSupabase();
  const [loaded, setLoaded] = useState(false);
  const [existing, setExisting] = useState<Contractor | null>(null);
  const [f, setF] = useState({ name: "", desc: "", years: "", areas: [] as string[], cats: [] as string[] });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  useEffect(() => {
    if (!sb || !userId) return;
    getContractor(sb, userId).then((c) => { setExisting(c); if (c) setF({ name: c.business_name, desc: c.description ?? "", years: c.experience_years?.toString() ?? "", areas: c.service_areas, cats: c.specialties }); setLoaded(true); })
      .catch((e: Error) => { setMsg({ tone: "danger", text: e.message }); setLoaded(true); });
  }, [sb, userId]);
  if (!loaded) return <Spinner />;
  async function save() {
    if (saving) return;
    const areas = f.areas;
    if (f.name.trim().length < 2) return setMsg({ tone: "danger", text: "יש להזין שם עסק" });
    if (!f.cats.length) return setMsg({ tone: "danger", text: "יש לבחור לפחות תחום אחד" });
    if (!areas.length) return setMsg({ tone: "danger", text: "יש להזין לפחות אזור שירות אחד " });
    const years = f.years ? Number(f.years) : null;
    if (years !== null && !(years >= 0 && years <= 80)) return setMsg({ tone: "danger", text: "ותק לא תקין" });
    setSaving(true);
    try { await saveContractor(sb!, userId!, { business_name: f.name.trim(), description: f.desc.trim(), experience_years: years, service_areas: areas, specialties: f.cats }, !!existing); setExisting(await getContractor(sb!, userId!)); setMsg({ tone: "success", text: "הפרופיל נשמר" }); }
    catch (e) { setMsg({ tone: "danger", text: (e as Error).message }); }
    finally { setSaving(false); }
  }
  return (
    <>
      <PageHeader title="פרופיל עסקי" subtitle="הפרופיל קובע אילו בקשות יוצגו לך: לפי תחומי התמחות ואזורי שירות." actions={existing ? <Badge tone={existing.verified ? "success" : "warning"}>{existing.verified ? "מאומת ע״י מנהל" : "טרם אומת"}</Badge> : undefined} />
      {msg && <Notice tone={msg.tone} className="mb-4">{msg.text}</Notice>}
      <Card className="max-w-2xl space-y-4">
        <Field label="שם העסק" htmlFor="c-name"><Input id="c-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="תיאור" htmlFor="c-desc"><Textarea id="c-desc" value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} /></Field>
        <Field label="שנות ניסיון" htmlFor="c-years"><Input id="c-years" type="number" min={0} value={f.years} onChange={(e) => setF({ ...f, years: e.target.value })} /></Field>
        <Field label="אזורי שירות" hint="בחרו ערים או אזור שלם בלחיצה אחת"><CityPicker value={f.areas} onChange={(areas) => setF({ ...f, areas })} /></Field>
        <fieldset><legend className="mb-2 text-sm font-medium">תחומי התמחות</legend><div className="grid gap-2 sm:grid-cols-3">{CATS.map((c) => (
          <label key={c} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 p-2 text-sm"><input type="checkbox" className="accent-brand" checked={f.cats.includes(c)} onChange={() => setF({ ...f, cats: f.cats.includes(c) ? f.cats.filter((x) => x !== c) : [...f.cats, c] })} />{WORK_LABEL[c]}</label>))}</div></fieldset>
        <Button onClick={save} disabled={saving}>שמירה</Button>
        <p className="text-xs text-slate-500">אימות קבלן נעשה ידנית על ידי מנהל מערכת. תג &quot;מאומת&quot; מוצג רק אם אושר. תיק עבודות ומסמכי הסמכה יתווספו בהמשך.</p>
      </Card>
      {existing && userId && <div className="mt-6 space-y-6"><PortfolioManager uid={userId} /><DocumentsManager uid={userId} /><div className="max-w-2xl"><ReviewList contractorId={userId} /></div></div>}
    </>
  );
}
export default function Page() { return <RoleGate need="contractor"><Form /></RoleGate>; }
