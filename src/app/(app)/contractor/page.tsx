"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RoleGate } from "@/components/role-gate";
import { useStore } from "@/components/store";
import { Badge, Card, CardTitle, EmptyState, LinkButton, Notice, PageHeader, Spinner, Stat } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { getContractor, listMyQuotes, listOpenRequests, type Contractor, type ContractorQuoteRow, type OpenRequest } from "@/lib/marketplace";
import { WORK_LABEL, type WorkCategory } from "@/lib/schemas";
import { formatILS } from "@/lib/money";

function Dash() {
  const { userId } = useStore();
  const sb = getSupabase();
  const [d, setD] = useState<{ c: Contractor | null; reqs: OpenRequest[]; qs: ContractorQuoteRow[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!sb || !userId) return;
    Promise.all([getContractor(sb, userId), listOpenRequests(sb), listMyQuotes(sb, userId)]).then(([c, reqs, qs]) => setD({ c, reqs, qs })).catch((e: Error) => setErr(e.message));
  }, [sb, userId]);
  if (err) return <Notice tone="danger">{err}</Notice>;
  if (!d) return <Spinner />;
  if (!d.c) return <EmptyState title="השלימו את הפרופיל העסקי" text="כדי לקבל בקשות מתאימות יש להגדיר שם עסק, תחומי התמחות ואזורי שירות." action={<LinkButton href="/contractor/profile">למילוי הפרופיל</LinkButton>} />;
  const drafts = d.qs.filter((q) => q.status === "draft"), sent = d.qs.filter((q) => q.status !== "draft");
  return (
    <>
      <PageHeader title={`שלום, ${d.c.business_name}`} subtitle="בקשות שיפוץ מתאימות לתחומים ולאזורי השירות שלך." actions={<Badge tone={d.c.verified ? "success" : "warning"}>{d.c.verified ? "מאומת" : "טרם אומת"}</Badge>} />
      <div className="grid gap-4 sm:grid-cols-3"><Stat label="בקשות חדשות מתאימות" value={d.reqs.length} /><Stat label="טיוטות הצעה" value={drafts.length} /><Stat label="הצעות שנשלחו" value={sent.length} /></div>
      <Card className="mt-6"><CardTitle>בקשות מתאימות</CardTitle>
        {!d.reqs.length ? <p className="text-sm text-slate-500">אין כרגע בקשות מתאימות. ודאו שהפרופיל כולל את אזור השירות בכתיב זהה לעיר בנכס.</p> : <ul className="divide-y divide-slate-100">{d.reqs.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-3"><div className="flex-1"><p className="font-semibold">{r.area} · {r.payload.rooms.map((x) => x.name).join(", ")}</p><p className="text-xs text-slate-500">{r.payload.categories.map((c) => WORK_LABEL[c as WorkCategory] ?? c).join(", ")}</p></div><Link className="text-sm text-brand underline" href={`/contractor/requests/${r.id}`}>צפייה והגשת הצעה</Link></li>))}</ul>}</Card>
      {sent.length > 0 && <Card className="mt-6"><CardTitle>הצעות שנשלחו</CardTitle><ul className="text-sm">{sent.map((q) => <li key={q.id} className="flex justify-between border-b border-slate-100 py-1"><span>{q.quote.items.length} פריטים</span><span className="num font-semibold">{formatILS(q.total)}</span></li>)}</ul></Card>}
    </>
  );
}
export default function Page() { return <RoleGate need="contractor"><Dash /></RoleGate>; }
