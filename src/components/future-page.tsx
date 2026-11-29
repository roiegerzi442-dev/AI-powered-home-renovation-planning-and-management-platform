import { Hammer } from "lucide-react";
import { Badge, Card, PageHeader } from "./ui";
export function FuturePage({ title, phase, items }: { title: string; phase: string; items: string[] }) {
  return (
    <>
      <PageHeader title={title} subtitle="תכונה עתידית — עדיין לא מומשה" />
      <Card className="max-w-2xl">
        <Badge tone="warning"><Hammer className="h-3 w-3" aria-hidden /> {phase}</Badge>
        <p className="mt-3 text-sm text-slate-600">המסך הזה מסומן במפורש כתכונה עתידית ואינו פעיל במצב הדגמה. מה מתוכנן:</p>
        <ul className="mt-3 list-disc space-y-1 ps-5 text-sm">{items.map((i) => <li key={i}>{i}</li>)}</ul>
      </Card>
    </>
  );
}
