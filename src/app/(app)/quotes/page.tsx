"use client";
import Link from "next/link";
import { useStore } from "@/components/store";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { formatILS } from "@/lib/money";
import { normalizeQuote } from "@/lib/quotes";

export default function QuotesIndex() {
  const { state } = useStore();
  const rows = state.projects.filter((p) => p.quotes.length || p.boq.length);
  return (
    <>
      <PageHeader title="הצעות מחיר" subtitle="כל ההצעות וההשוואות לפי פרויקט." />
      {!rows.length ? <EmptyState title="אין הצעות עדיין" text="צרו פרויקט ואשרו כתב כמויות כדי לבקש הצעות." /> : (
        <div className="space-y-4">{rows.map((p) => (
          <Card key={p.id}><div className="mb-3 flex items-center justify-between"><div><p className="font-bold">{p.name}</p><p className="text-sm text-slate-500">{p.quotes.length} הצעות · תקציב {formatILS(p.budgetAgorot)}</p></div><Link className="text-sm text-brand underline" href={`/projects/${p.id}/quotes`}>פתיחת השוואה</Link></div>
            <ul className="grid gap-2 sm:grid-cols-3">{p.quotes.map((q) => <li key={q.id} className="rounded-xl bg-slate-50 p-3 text-sm"><p className="font-semibold">{q.contractorName}</p><p className="num">{formatILS(normalizeQuote(q).displayedTotal)}</p>{p.selectedQuoteId === q.id && <Badge tone="success">נבחרה</Badge>}</li>)}{!p.quotes.length && <li className="text-sm text-slate-400">עדיין לא התקבלו הצעות</li>}</ul></Card>))}</div>)}
    </>
  );
}
