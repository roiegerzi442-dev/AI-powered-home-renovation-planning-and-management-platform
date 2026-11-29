"use client";
import Link from "next/link";
import { use } from "react";
import { useProject } from "@/lib/hooks/use-project";
import { Analysis } from "@/components/analysis";
import { Badge, Card, CardTitle, LinkButton } from "@/components/ui";
import { FINISH_LABEL, WORK_LABEL } from "@/lib/schemas";
import { formatILS, formatNumber } from "@/lib/money";
import { boqTotals } from "@/lib/boq";

export default function ProjectOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { project } = useProject(id);
  if (!project) return null;
  const t = boqTotals(project.boq);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2"><CardTitle>מידות החדרים (צילום מצב קפוא)</CardTitle>
        <p className="mb-3 text-xs text-slate-500">המידות נשלפו אוטומטית מפרופיל הנכס בעת יצירת הפרויקט. שינויים עתידיים בנכס לא ישפיעו על פרויקט זה.</p>
        <div className="grid gap-3 sm:grid-cols-2">{project.snapshot.map((s) => (
          <div key={s.roomId} className="rounded-xl bg-slate-50 p-3 text-sm" data-testid="snapshot-room"><p className="font-bold">{s.name}</p>
            <p>אורך × רוחב: <span className="num font-semibold">{s.lengthM} × {s.widthM}</span> מ׳ · שטח <b data-testid="snap-area">{formatNumber(s.areaSqm)}</b> מ״ר</p>
            <p>היקף {s.perimeterM} מ׳ · תקרה {s.ceilingHeightM} מ׳</p><p>קירות ברוטו {formatNumber(s.grossWallSqm)} מ״ר · נטו {formatNumber(s.netWallSqm)} מ״ר</p>
            <p className="text-xs text-slate-500">צולם {new Date(s.takenAt).toLocaleDateString("he-IL")} · {s.verification === "verified" ? "מידות מאומתות" : "מידות לא מאומתות"}</p></div>))}</div></Card>
      <Card><CardTitle>סיכום</CardTitle>
        <dl className="space-y-2 text-sm"><div className="flex justify-between"><dt className="text-slate-500">גימור</dt><dd className="font-semibold">{FINISH_LABEL[project.finish]}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">תקציב</dt><dd className="font-semibold">{formatILS(project.budgetAgorot)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">אומדן כתב כמויות</dt><dd className="font-semibold">{formatILS(t.minInclVat)}–{formatILS(t.maxInclVat)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">הצעות</dt><dd className="font-semibold">{project.quotes.length}</dd></div></dl>
        <div className="mt-4 flex flex-wrap gap-1">{project.scope.map((s) => <Badge key={s} tone="brand">{WORK_LABEL[s]}</Badge>)}</div>
        <div className="mt-4 flex flex-col gap-2"><LinkButton href={`/projects/${id}/boq`} variant="soft">כתב כמויות</LinkButton><LinkButton href={`/projects/${id}/quotes`} variant="secondary">השוואת הצעות</LinkButton><LinkButton href={`/projects/${id}/forecast`} variant="secondary">תחזית תקציב</LinkButton></div></Card>
      {project.photos.length > 0 && <Card className="lg:col-span-2"><CardTitle>תמונות</CardTitle><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{project.photos.map((p) => (<figure key={p.id}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={p.dataUrl} alt={p.label} className="aspect-[4/3] w-full rounded-lg object-cover" /><figcaption className="mt-1 text-xs text-slate-500">{p.label} · {p.kind === "current" ? "מצב קיים" : "השראה"}</figcaption></figure>))}</div></Card>}
      {project.photoAnalysis && <Card><CardTitle>ניתוח תמונות</CardTitle><Analysis a={project.photoAnalysis} /></Card>}
      {project.notes && <Card className="lg:col-span-3"><CardTitle>דרישות נוספות</CardTitle><p className="text-sm">{project.notes}</p></Card>}
      <p className="text-xs text-slate-500 lg:col-span-3"><Link href="/projects" className="underline">חזרה לכל הפרויקטים</Link></p>
    </div>
  );
}
