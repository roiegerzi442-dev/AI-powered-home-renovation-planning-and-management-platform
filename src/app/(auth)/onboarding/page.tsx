"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/store";
import { PropertyFormView } from "@/components/property-form";
import { Button, Card, Notice, Spinner } from "@/components/ui";

export default function Onboarding() {
  const [type, setType] = useState<"owner" | "contractor" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { run, ready } = useStore();
  const router = useRouter();
  if (!ready) return <Spinner />;
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-extrabold">ברוכים הבאים</h1>
      {!type ? <><p className="text-sm text-slate-600">איזה סוג חשבון?</p><div className="grid grid-cols-2 gap-3"><Button variant="secondary" onClick={() => setType("owner")}>בעל נכס</Button><Button variant="secondary" onClick={() => setType("contractor")}>קבלן</Button></div></> : type === "contractor" ? (
        <p>צרו חשבון קבלן או התחברו כדי להגדיר פרטי עסק, תחומים ואזורי שירות. <Link className="underline" href="/register?role=contractor">להרשמת קבלן</Link> · <Link className="underline" href="/contractor/profile">לפרופיל העסקי</Link></p>
      ) : (<><p className="text-sm text-slate-600">צרו את הנכס הראשון. אחר כך תעלו תכנית ותאמתו חדרים בעמוד הנכס.</p>
        {err && <Notice tone="danger">{err}</Notice>}
        <PropertyFormView submitLabel="יצירת נכס והמשך" onSubmit={(v) => { try { const p = run((r) => r.createProperty(v)); router.push(`/properties/${p.id}`); } catch (e) { setErr((e as Error).message); } }} /></>)}
      <Link className="block text-center text-sm text-brand underline" href="/dashboard">דילוג ללוח הבקרה</Link>
    </Card>
  );
}
