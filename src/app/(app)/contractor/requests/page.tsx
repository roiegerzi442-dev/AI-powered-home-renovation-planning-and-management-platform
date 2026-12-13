"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RoleGate } from "@/components/role-gate";
import { Badge, Card, EmptyState, Notice, PageHeader, Spinner } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { listOpenRequests, type OpenRequest } from "@/lib/marketplace";
import { FINISH_LABEL, WORK_LABEL, type FinishLevel, type WorkCategory } from "@/lib/schemas";

function List() {
  const sb = getSupabase();
  const [reqs, setReqs] = useState<OpenRequest[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (sb) listOpenRequests(sb).then(setReqs).catch((e: Error) => setErr(e.message)); }, [sb]);
  if (err) return <Notice tone="danger">{err}</Notice>;
  if (!reqs) return <Spinner />;
  return (
    <>
      <PageHeader title="בקשות שיפוץ" subtitle="רק בקשות פתוחות שמתאימות לתחומים ולאזורי השירות שלך." />
      {!reqs.length ? <EmptyState title="אין בקשות מתאימות" text="הרחיבו את תחומי ההתמחות או אזורי השירות בפרופיל." /> : (
        <div className="grid gap-4 md:grid-cols-2">{reqs.map((r) => (
          <Link key={r.id} href={`/contractor/requests/${r.id}`}><Card className="transition hover:shadow-lg"><p className="font-bold">{r.area}</p><p className="text-sm text-slate-600">{r.payload.rooms.map((x) => `${x.name} (${x.areaSqm} מ״ר)`).join(", ")}</p>
            <div className="mt-2 flex flex-wrap gap-1">{r.payload.categories.map((c) => <Badge key={c} tone="brand">{WORK_LABEL[c as WorkCategory] ?? c}</Badge>)}<Badge>{FINISH_LABEL[r.payload.finish as FinishLevel] ?? r.payload.finish}</Badge></div></Card></Link>))}</div>)}
    </>
  );
}
export default function Page() { return <RoleGate need="contractor"><List /></RoleGate>; }
