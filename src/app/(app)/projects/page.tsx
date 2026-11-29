"use client";
import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { useStore } from "@/components/store";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { formatILS } from "@/lib/money";

const STATUS: Record<string, string> = { draft: "טיוטה", planning: "בתכנון", quotes: "השוואת הצעות", active: "בביצוע", done: "הושלם" };
export default function ProjectsPage() {
  const { state } = useStore();
  return (
    <>
      <PageHeader title="פרויקטים" actions={<Link href="/projects/new"><Button><Plus className="h-4 w-4" aria-hidden /> שיפוץ חדש</Button></Link>} />
      {state.wizard && <Card className="mb-4 flex items-center justify-between bg-brand-50"><p className="text-sm font-medium">יש לך אשף שיפוץ שלא הושלם (שלב {state.wizard.step + 1} מתוך 7).</p><Link href="/projects/new"><Button size="sm">המשך</Button></Link></Card>}
      {!state.projects.length ? <EmptyState title="אין פרויקטים עדיין" text="התחילו שיפוץ חדש מבחירת חדר בתכנית." action={<Link href="/projects/new"><Button>שיפוץ חדש</Button></Link>} /> : (
        <div className="grid gap-4 md:grid-cols-2">{state.projects.map((p) => (
          <Link key={p.id} href={`/projects/${p.id}`} data-testid="project-card"><Card className="transition hover:-translate-y-0.5 hover:shadow-lg"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand"><FolderKanban /></span><div className="min-w-0 flex-1"><p className="truncate font-bold">{p.name}</p><p className="text-sm text-slate-500">{p.propertyName}</p></div><Badge tone="brand">{STATUS[p.status]}</Badge></div>
            <p className="mt-3 text-sm text-slate-600">תקציב {formatILS(p.budgetAgorot)} · {p.quotes.length} הצעות</p></Card></Link>))}</div>)}
    </>
  );
}
