"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/components/store";
import { PropertyFormView } from "@/components/property-form";
import { Badge, Button, Card, EmptyState, Notice, PageHeader } from "@/components/ui";
import { formatNumber } from "@/lib/money";

export default function PropertiesPage() {
  const { state, run } = useStore();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <PageHeader title="הנכסים שלי" subtitle="פרופיל דיגיטלי קבוע לכל נכס — מידות החדרים נשמרות ומשמשות בכל פרויקט." actions={<Button onClick={() => setCreating((v) => !v)}><Plus className="h-4 w-4" aria-hidden /> נכס חדש</Button>} />
      {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
      {creating && (
        <Card className="mb-6">
          <h2 className="mb-4 text-lg font-bold">נכס חדש</h2>
          <PropertyFormView submitLabel="יצירת נכס" onSubmit={(v) => { try { const p = run((r) => r.createProperty(v)); setCreating(false); router.push(`/properties/${p.id}`); } catch (e) { setError((e as Error).message); } }} />
        </Card>
      )}
      {!state.properties.length ? <EmptyState title="עדיין אין נכסים" text="הוסיפו נכס ראשון כדי להתחיל לתכנן שיפוץ." /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {state.properties.map((p) => (
            <Card key={p.id} className="flex flex-col gap-3" data-testid="property-card">
              <div className="flex items-start gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand"><Building2 /></span>
                <div className="min-w-0"><h3 className="truncate font-bold">{p.name}</h3><p className="truncate text-sm text-slate-500">{p.address}, {p.city}</p></div></div>
              <div className="flex flex-wrap gap-2 text-xs"><Badge>{formatNumber(p.totalAreaSqm, 1)} מ״ר</Badge><Badge>{p.rooms.length} חללים</Badge><Badge>קומה {p.floor}</Badge>
                {p.rooms.some((r) => r.verification !== "verified") && <Badge tone="warning">יש חדרים שטרם אומתו</Badge>}</div>
              <div className="mt-auto flex gap-2">
                <Link href={`/properties/${p.id}`} className="flex-1"><Button className="w-full" variant="soft">פתיחת פרופיל</Button></Link>
                <Button variant="ghost" aria-label={`מחיקת ${p.name}`} onClick={() => { if (confirm(`למחוק את "${p.name}" ואת הפרויקטים שלו? פעולה זו אינה הפיכה.`)) run((r) => r.deleteProperty(p.id)); }}><Trash2 className="h-4 w-4 text-danger" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
