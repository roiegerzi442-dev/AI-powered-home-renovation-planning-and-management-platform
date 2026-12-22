"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, BarChart3, Building2, Calculator, FolderKanban, Hammer, LayoutDashboard, Menu, MessageSquare, PlusCircle, ReceiptText, RotateCcw, Settings, ShieldCheck, Store, Tags, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "./store";
import { getSupabase } from "@/lib/supabase/client";
import { Badge, Button, Spinner } from "./ui";
import { ThemeToggle } from "./theme-toggle";

const NAV = [
  { href: "/dashboard", label: "סקירה כללית", icon: LayoutDashboard },
  { href: "/properties", label: "הנכסים שלי", icon: Building2 },
  { href: "/projects", label: "פרויקטים", icon: FolderKanban },
  { href: "/projects/new", label: "שיפוץ חדש", icon: PlusCircle },
  { href: "/quotes", label: "הצעות מחיר", icon: ReceiptText },
  { href: "/assistant", label: "עוזר פרויקט", icon: MessageSquare },
  { href: "/calculator", label: "מחשבון שיפוצים", icon: Calculator },
  { href: "/market-prices", label: "מאגר מחירים", icon: Tags },
  { href: "/professionals", label: "בעלי מקצוע", icon: Hammer },
  { href: "/messages", label: "הודעות", icon: MessageSquare },
  { href: "/account", label: "החשבון שלי", icon: ShieldCheck },
  { href: "/settings", label: "הגדרות", icon: Settings },
];
const CONTRACTOR_NAV = [
  { href: "/contractor", label: "סקירה כללית", icon: LayoutDashboard },
  { href: "/contractor/requests", label: "בקשות שיפוץ", icon: FolderKanban },
  { href: "/contractor/quotes", label: "ההצעות שלי", icon: ReceiptText },
  { href: "/contractor/projects", label: "פרויקטים שאושרו", icon: Building2 },
  { href: "/messages", label: "הודעות", icon: MessageSquare },
  { href: "/contractor/profile", label: "פרופיל עסקי", icon: Hammer },
  { href: "/account", label: "החשבון שלי", icon: ShieldCheck },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { ready, reset, mode, syncError, role, userId } = useStore();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const sb = getSupabase();
    if (mode !== "cloud" || !sb || !userId) return;
    const load = async () => { const { count } = await sb.from("notifications").select("id", { count: "exact", head: true }).eq("read", false); setUnread(count ?? 0); };
    void load(); const t = setInterval(() => void load(), 30000); return () => clearInterval(t);
  }, [mode, userId, path]);
  const items = role === "contractor" ? CONTRACTOR_NAV : NAV;
  const extra = role === "admin" ? [{ href: "/admin", label: "ניהול מערכת", icon: ShieldCheck }] : [];
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/projects" ? path === "/projects" || (path.startsWith("/projects/") && !path.startsWith("/projects/new")) : path === href || path.startsWith(href + "/"));

  const nav = (
    <nav aria-label="ניווט ראשי" className="flex flex-1 flex-col gap-1">
      {items.map((n) => (
        <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active(n.href) ? "page" : undefined}
          className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors", active(n.href) ? "btn-glow text-on-brand shadow-glow" : "text-white/70 hover:bg-white/10 hover:text-white")}>
          <n.icon className="h-[18px] w-[18px]" aria-hidden /> <span className="flex-1">{n.label}</span>
          
        </Link>
      ))}
      {extra.map((n) => (
        <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active(n.href) ? "page" : undefined}
          className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/70 hover:bg-white/10", active(n.href) && "btn-glow text-on-brand shadow-glow")}>
          <n.icon className="h-[18px] w-[18px]" aria-hidden /> <span className="flex-1">{n.label}</span>
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-6 border-e border-white/5 bg-navy p-4 lg:flex">
        <Link href="/" className="flex items-center gap-2 px-2 pt-2 text-white"><span className="btn-glow grid h-9 w-9 place-items-center rounded-xl text-on-brand shadow-glow"><BarChart3 className="h-5 w-5" /></span><span className="text-xl font-extrabold">Renov<span className="text-brand">AI</span></span></Link>
        {nav}
        {mode === "demo" && <div className="rounded-xl bg-white/10 p-3 text-xs text-white/70"><Store className="mb-1 h-4 w-4" />הנתונים בדיוניים ונשמרים בדפדפן שלכם בלבד.</div>}
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="תפריט">
          <button className="absolute inset-0 bg-black/40" aria-label="סגירת תפריט" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 start-0 flex w-72 flex-col gap-6 bg-navy p-4">
            <button className="self-end text-white" onClick={() => setOpen(false)} aria-label="סגירה"><X /></button>
            {nav}
          </aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-canvas/80 px-4 py-2.5 backdrop-blur-xl">
          <button className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="פתיחת תפריט"><Menu /></button>
          {mode === "demo" ? <Badge tone="warning" data-testid="demo-badge">מצב הדגמה</Badge> : <Badge tone="success" data-testid="cloud-badge">מחובר · נכסים נשמרים בענן</Badge>}
          {mode === "demo" && <p className="hidden text-xs text-slate-500 sm:block">נתונים בדיוניים · מחירים להמחשה בלבד</p>}
          <div className="flex-1" />
          <ThemeToggle />
          {mode === "cloud" && <Link href="/notifications" aria-label={`התראות${unread ? ` (${unread} חדשות)` : ""}`} className="relative rounded-lg p-2 hover:bg-slate-100"><Bell className="h-5 w-5" />{unread > 0 && <span className="absolute -end-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white" data-testid="unread">{unread}</span>}</Link>}
          {mode === "demo" && <Button size="sm" variant="ghost" onClick={() => { if (confirm("לאפס את נתוני ההדגמה למצב ההתחלתי?")) reset(); }}><RotateCcw className="h-4 w-4" aria-hidden /> איפוס הדגמה</Button>}
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6">{syncError && <div role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger-50 p-3 text-sm text-danger-ink">{syncError}</div>}{ready ? children : <Spinner />}</main>
      </div>
    </div>
  );
}
