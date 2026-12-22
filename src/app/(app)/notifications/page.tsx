"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/components/store";
import { Badge, Button, Card, EmptyState, Notice, PageHeader, Spinner } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { describeNotification } from "@/lib/notification-text";
import { listNotifications, markAllRead, type AppNotification } from "@/lib/marketplace";

const describe = (n: AppNotification) => { const d = describeNotification(n); return { text: d.text, href: d.path }; };

export default function Page() {
  const { ready, mode, userId } = useStore();
  const sb = getSupabase();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (mode === "cloud" && sb) listNotifications(sb).then(setItems).catch((e: Error) => setErr(e.message)); }, [mode, sb]);
  if (!ready) return <Spinner />;
  if (mode !== "cloud") return <Notice tone="info">התראות זמינות רק עם חשבון אמיתי.</Notice>;
  return (
    <>
      <PageHeader title="התראות" actions={<Button variant="secondary" onClick={async () => { try { await markAllRead(sb!, userId!); setItems((await listNotifications(sb!))); } catch (e) { setErr((e as Error).message); } }}>סימון הכול כנקרא</Button>} />
      {err && <Notice tone="danger">{err}</Notice>}
      {!items ? <Spinner /> : !items.length ? <EmptyState title="אין התראות" /> : <div className="space-y-2">{items.map((n) => { const d = describe(n); return <Link key={n.id} href={d.href}><Card className="flex items-center gap-3 transition hover:shadow-lg">{!n.read && <Badge tone="brand">חדש</Badge>}<span className="flex-1 text-sm font-medium">{d.text}</span><span className="text-xs text-slate-400">{new Date(n.created_at).toLocaleString("he-IL")}</span></Card></Link>; })}</div>}
    </>
  );
}
