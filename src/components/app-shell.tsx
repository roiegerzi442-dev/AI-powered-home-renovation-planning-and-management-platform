"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BarChart3, Building2, Calculator, FolderKanban, Hammer, LayoutDashboard, Menu, MessageSquare, PlusCircle, ReceiptText, RotateCcw, Settings, ShieldCheck, Store, Tags, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "./store";
import { Badge, Button, Spinner } from "./ui";

const NAV = [
  { href: "/dashboard", label: "סקירה כללית", icon: LayoutDashboard },
  { href: "/properties", label: "הנכסים שלי", icon: Building2 },
  { href: "/projects", label: "פרויקטים", icon: FolderKanban },
  { href: "/projects/new", label: "שיפוץ חדש", icon: PlusCircle },
  { href: "/quotes", label: "הצעות מחיר", icon: ReceiptText },
  { href: "/calculator", label: "מחשבון שיפוצים", icon: Calculator },
  { href: "/market-prices", label: "מאגר מחירים", icon: Tags },
  { href: "/messages", label: "הודעות", icon: MessageSquare, future: true },
  { href: "/account", label: "החשבון שלי", icon: ShieldCheck },
  { href: "/settings", label: "הגדרות", icon: Settings },
];
const FUTURE = [
  { href: "/contractor", label: "אזור קבלנים", icon: Hammer },
  { href: "/admin", label: "ניהול מערכת", icon: ShieldCheck },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { ready, reset, mode, syncError } = useStore();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/projects" ? path === "/projects" || (path.startsWith("/projects/") && !path.startsWith("/projects/new")) : path === href || path.startsWith(href + "/"));

  const nav = (
    <nav aria-label="ניווט ראשי" className="flex flex-1 flex-col gap-1">
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active(n.href) ? "page" : undefined}
          className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors", active(n.href) ? "bg-brand text-white shadow-md shadow-brand/30" : "text-slate-300 hover:bg-white/10 hover:text-white")}>
          <n.icon className="h-[18px] w-[18px]" aria-hidden /> <span className="flex-1">{n.label}</span>
          {n.future && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px]">בקרוב</span>}
        </Link>
      ))}
      <p className="mt-5 px-3 text-[11px] font-semibold text-slate-500">תכונות עתידיות</p>
      {FUTURE.map((n) => (
        <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active(n.href) ? "page" : undefined}
          className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-400 hover:bg-white/10", active(n.href) && "bg-white/10 text-white")}>
          <n.icon className="h-[18px] w-[18px]" aria-hidden /> <span className="flex-1">{n.label}</span>
          <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px]">בקרוב</span>
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-6 bg-navy p-4 lg:flex">
        <Link href="/" className="flex items-center gap-2 px-2 pt-2 text-white"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand"><BarChart3 className="h-5 w-5" /></span><span className="text-xl font-extrabold">RenovAI</span></Link>
        {nav}
        <div className="rounded-xl bg-white/10 p-3 text-xs text-slate-300"><Store className="mb-1 h-4 w-4" />הנתונים בדיוניים ונשמרים בדפדפן שלכם בלבד.</div>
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
        <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur">
          <button className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="פתיחת תפריט"><Menu /></button>
          {mode === "demo" ? <Badge tone="warning" data-testid="demo-badge">מצב הדגמה</Badge> : <Badge tone="success" data-testid="cloud-badge">מחובר · נכסים נשמרים בענן</Badge>}
          <p className="hidden text-xs text-slate-500 sm:block">{mode === "demo" ? "נתונים בדיוניים · מחירים להמחשה בלבד · AI מדומה" : "פרויקטים והצעות עדיין מקומיים בדפדפן · מחירים להמחשה · AI מדומה"}</p>
          <div className="flex-1" />
          {mode === "demo" && <Button size="sm" variant="ghost" onClick={() => { if (confirm("לאפס את נתוני ההדגמה למצב ההתחלתי?")) reset(); }}><RotateCcw className="h-4 w-4" aria-hidden /> איפוס הדגמה</Button>}
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6">{syncError && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-danger-50 p-3 text-sm text-red-900">{syncError}</div>}{ready ? children : <Spinner />}</main>
      </div>
    </div>
  );
}
