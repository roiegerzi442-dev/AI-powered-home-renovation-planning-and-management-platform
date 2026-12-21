"use client";
import Link from "next/link";
import { use } from "react";
import { usePathname } from "next/navigation";
import { useProject } from "@/lib/hooks/use-project";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatILS } from "@/lib/money";

export default function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const path = usePathname();
  const { project } = useProject(id);
  if (!project) return <EmptyState title="הפרויקט לא נמצא" action={<Link className="text-brand underline" href="/projects">חזרה לפרויקטים</Link>} />;
  const tabs = [["", "סקירה"], ["/boq", "כתב כמויות"], ["/quotes", "הצעות מחיר"], ["/forecast", "תחזית תקציב"], ["/manage", "ניהול פרויקט"]];
  return (
    <>
      <PageHeader title={project.name} subtitle={`${project.propertyName} · תקציב ${formatILS(project.budgetAgorot)}`} actions={project.isDemoSample ? <Badge tone="warning">פרויקט לדוגמה (הדגמה)</Badge> : undefined} />
      <nav aria-label="מסכי פרויקט" className="no-print mb-6 flex gap-1 overflow-x-auto rounded-xl bg-surface p-1 shadow-card">
        {tabs.map(([href, label]) => { const full = `/projects/${id}${href}`; const on = path === full; return (
          <Link key={href} href={full} aria-current={on ? "page" : undefined} className={cn("whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold", on ? "bg-brand text-on-brand" : "text-slate-600 hover:bg-slate-50")}>{label}</Link>); })}
      </nav>
      {children}
    </>
  );
}
