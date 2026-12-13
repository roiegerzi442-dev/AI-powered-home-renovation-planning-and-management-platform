"use client";
import { useEffect, useState } from "react";
import { RoleGate } from "@/components/role-gate";
import { Badge, Button, Card, EmptyState, Notice, PageHeader, Spinner } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { listAllContractors, setVerified, type Contractor } from "@/lib/marketplace";
import { WORK_LABEL, type WorkCategory } from "@/lib/schemas";

function Admin() {
  const sb = getSupabase();
  const [rows, setRows] = useState<Contractor[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => listAllContractors(sb!).then(setRows).catch((e: Error) => setErr(e.message));
  useEffect(() => { if (sb) void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows) return err ? <Notice tone="danger">{err}</Notice> : <Spinner />;
  return (
    <>
      <PageHeader title="ניהול מערכת" subtitle="אימות קבלנים. תג ״מאומת״ מוצג לבעלי נכסים רק לאחר אישורך — ואין לאשר ללא בדיקה בפועל של העסק." />
      {err && <Notice tone="danger" className="mb-3">{err}</Notice>}
      {!rows.length ? <EmptyState title="אין קבלנים רשומים" /> : <div className="space-y-3">{rows.map((c) => (
        <Card key={c.id} className="flex flex-wrap items-center gap-3"><div className="min-w-0 flex-1"><p className="font-bold">{c.business_name}</p><p className="text-xs text-slate-500">{c.service_areas.join(", ") || "ללא אזורי שירות"} · {c.specialties.map((s) => WORK_LABEL[s as WorkCategory] ?? s).join(", ") || "ללא תחומים"} · ותק {c.experience_years ?? "?"}</p>{c.description && <p className="mt-1 text-sm">{c.description}</p>}</div>
          <Badge tone={c.verified ? "success" : "warning"}>{c.verified ? "מאומת" : "לא מאומת"}</Badge>
          <Button size="sm" variant={c.verified ? "secondary" : "primary"} onClick={async () => { try { setErr(null); await setVerified(sb!, c.id, !c.verified); await load(); } catch (e) { setErr((e as Error).message); } }}>{c.verified ? "ביטול אימות" : "אימות"}</Button></Card>))}</div>}
    </>
  );
}
export default function Page() { return <RoleGate need="admin"><Admin /></RoleGate>; }
