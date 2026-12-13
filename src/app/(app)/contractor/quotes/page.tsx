"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RoleGate } from "@/components/role-gate";
import { useStore } from "@/components/store";
import { Badge, Card, EmptyState, Notice, PageHeader, Spinner } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { listMyQuotes, type ContractorQuoteRow } from "@/lib/marketplace";
import { formatILS } from "@/lib/money";

function List() {
  const { userId } = useStore();
  const sb = getSupabase();
  const [rows, setRows] = useState<ContractorQuoteRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (sb && userId) listMyQuotes(sb, userId).then(setRows).catch((e: Error) => setErr(e.message)); }, [sb, userId]);
  if (err) return <Notice tone="danger">{err}</Notice>;
  if (!rows) return <Spinner />;
  return (
    <>
      <PageHeader title="ההצעות שלי" />
      {!rows.length ? <EmptyState title="עדיין לא הגשת הצעות" /> : <div className="space-y-3">{rows.map((q) => (
        <Card key={q.id} className="flex flex-wrap items-center gap-3"><Badge tone={q.status === "draft" ? "neutral" : "success"}>{q.status === "draft" ? "טיוטה" : "נשלחה"}</Badge><span className="flex-1 text-sm">{q.quote.items.length} פריטים</span><span className="num font-bold">{formatILS(q.total)}</span>
          {q.request_id && <Link className="text-sm text-brand underline" href={`/contractor/requests/${q.request_id}`}>{q.status === "draft" ? "המשך עריכה" : "צפייה"}</Link>}</Card>))}</div>}
    </>
  );
}
export default function Page() { return <RoleGate need="contractor"><List /></RoleGate>; }
