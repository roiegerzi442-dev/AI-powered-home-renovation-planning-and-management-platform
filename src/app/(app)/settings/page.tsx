"use client";
import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/components/store";
import { EmailPrefCard } from "@/components/email-pref";
import { PricingConsentCard } from "@/components/pricing-consent";
import { PropertyFormView } from "@/components/property-form";
import { Button, Card, CardTitle, Field, Input, Notice, PageHeader, Select } from "@/components/ui";

export default function SettingsPage() {
  const { state, run, reset, mode, profile } = useStore();
  const [pid, setPid] = useState(state.properties[0]?.id ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const prop = state.properties.find((p) => p.id === pid);
  return (
    <>
      <PageHeader title="הגדרות" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardTitle>פרטי נכס</CardTitle><p className="mb-3 text-xs text-slate-500">עדכון פרטי הנכס — זהה לעריכה בעמוד הנכס.</p>
          {state.properties.length > 1 && <Field label="נכס" htmlFor="s-prop"><Select id="s-prop" value={pid} onChange={(e) => { setPid(e.target.value); setMsg(null); }}>{state.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>}
          {msg && <Notice tone="success" className="my-3">{msg}</Notice>}
          {prop ? <div key={prop.id} className="mt-3"><PropertyFormView defaults={prop} submitLabel="שמירה" onSubmit={(v) => { run((r) => r.updateProperty(prop.id, v)); setMsg("נשמר"); }} /></div> : <p className="text-sm text-slate-500">אין נכסים. <Link className="text-brand underline" href="/properties">יצירת נכס</Link></p>}</Card>
        <div className="space-y-6">
          <Card><CardTitle>חשבון</CardTitle>{mode === "demo" && <Notice tone="info" title="מצב הדגמה">נתוני הדוגמה נשמרים בדפדפן. <Link className="underline" href="/login">להתחברות</Link></Notice>}
            <div className="mt-3 grid gap-3"><Field label="שם"><Input disabled value={mode === "demo" ? "משתמש הדגמה" : profile?.name ?? "—"} readOnly /></Field><Field label="סוג חשבון"><Input disabled value={mode === "demo" ? "בעל נכס" : profile?.roleLabel ?? "—"} readOnly /></Field></div></Card>
          {mode === "demo" && <Card><CardTitle>נתוני הדגמה</CardTitle><p className="mb-3 text-sm text-slate-600">איפוס מוחק את כל השינויים בדפדפן זה וטוען מחדש את נתוני הדוגמה.</p><Button variant="danger" onClick={() => { if (confirm("לאפס את כל נתוני ההדגמה?")) { reset(); setMsg("הנתונים אופסו"); } }}>איפוס נתוני הדגמה</Button></Card>}
          <EmailPrefCard />
          <PricingConsentCard />
          <Card><CardTitle>פרטיות</CardTitle><p className="text-sm text-slate-600">{mode === "cloud" ? "תכניות ותמונות פרויקט נשמרות באחסון פרטי. בבקשת הצעות משתפים אזור כללי ותמונות שאישרתם במפורש. טיוטת השיפוץ נשמרת בדפדפן." : "נתוני הדוגמה נשמרים בדפדפן זה."}</p></Card></div>
      </div>
    </>
  );
}
