"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useStore } from "@/components/store";
import { PortfolioGallery, ReviewList } from "@/components/contractor-extras";
import { Badge, Card, Notice, PageHeader, Spinner } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { listAllContractors, type Contractor } from "@/lib/marketplace";
import { WORK_LABEL, type WorkCategory } from "@/lib/schemas";

/** Public (signed-in) contractor profile: business facts, portfolio and verified reviews. Documents are never shown here. */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { mode, ready } = useStore();
  const sb = getSupabase();
  const [c, setC] = useState<Contractor | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (sb) listAllContractors(sb).then((all) => setC(all.find((x) => x.id === id) ?? null)).catch((e: Error) => { setErr(e.message); setC(null); }); }, [sb, id]);
  if (!ready) return <Spinner />;
  if (mode !== "cloud") return <Notice tone="info">פרופילי קבלנים זמינים רק עם חשבון אמיתי.</Notice>;
  if (c === undefined) return <Spinner />;
  if (!c) return <Notice tone="warning">{err ?? "הקבלן לא נמצא"}</Notice>;
  return (
    <>
      <PageHeader title={c.business_name} actions={<Badge tone={c.verified ? "success" : "neutral"}>{c.verified ? "מאומת ע״י מנהל" : "טרם אומת"}</Badge>} subtitle={c.experience_years ? `${c.experience_years} שנות ניסיון` : undefined} />
      <div className="max-w-3xl space-y-6">
        <Card>
          {c.description && <p className="mb-3 text-sm">{c.description}</p>}
          <p className="text-sm"><b>תחומים:</b> {c.specialties.map((s) => WORK_LABEL[s as WorkCategory] ?? s).join(", ") || "—"}</p>
          <p className="mt-1 text-sm"><b>אזורי שירות:</b> {c.service_areas.join(", ") || "—"}</p>
          <p className="mt-3 text-xs text-slate-500">תג ״מאומת״ ניתן ידנית על ידי מנהל המערכת. הוא אינו המלצה, והמערכת אינה ממליצה על קבלן לפי מחיר בלבד.</p>
          <Link className="mt-2 inline-block text-sm text-brand underline" href="/messages">להודעות</Link>
        </Card>
        <PortfolioGallery contractorId={id} />
        <ReviewList contractorId={id} />
      </div>
    </>
  );
}
