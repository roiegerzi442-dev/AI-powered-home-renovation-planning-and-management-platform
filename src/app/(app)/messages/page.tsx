"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/components/store";
import { Button, Card, EmptyState, Input, Notice, PageHeader, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { getSupabase } from "@/lib/supabase/client";
import { MAX_MESSAGE_IMAGES, uploadThreadImage } from "@/lib/lifecycle-data";
import { contractorNames, listMessages, listThreads, sendMessage, type Message, type Thread } from "@/lib/marketplace";

type Key = { project: string; contractor: string };

function Chat() {
  const { ready, mode, userId, role, state } = useStore();
  const qs = useSearchParams();
  const sb = getSupabase();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [active, setActive] = useState<Key | null>(qs.get("project") && qs.get("contractor") ? { project: qs.get("project")!, contractor: qs.get("contractor")! } : null);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async () => { if (!sb) return; try { const t = await listThreads(sb); setThreads(t); setNames(await contractorNames(sb, [...new Set([...t.map((x) => x.contractor_id), ...(active ? [active.contractor] : [])])])); } catch (e) { setErr((e as Error).message); } }, [sb, active]);
  const loadMsgs = useCallback(async () => { if (!sb || !active) return; try { setMsgs(await listMessages(sb, active.project, active.contractor)); } catch (e) { setErr((e as Error).message); } }, [sb, active]);
  // Data fetching on mount/selection: state is set only after the awaited request resolves.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (mode === "cloud") void loadThreads(); }, [mode, loadThreads]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (mode !== "cloud") return; void loadMsgs(); const t = setInterval(() => { void loadMsgs(); void loadThreads(); }, 10000); return () => clearInterval(t); }, [mode, loadMsgs, loadThreads]);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [msgs]);

  if (!ready) return <Spinner />;
  if (mode !== "cloud") return <Notice tone="info" title="נדרשת התחברות">הודעות זמינות רק עם חשבון אמיתי (לא במצב הדגמה).</Notice>;
  const label = (t: Key) => (role === "contractor" ? `פרויקט ${t.project.slice(0, 6)}` : `${names[t.contractor] ?? "קבלן"} · ${state.projects.find((p) => p.id === t.project)?.name ?? "פרויקט"}`);
  const all: Key[] = [...threads.map((t) => ({ project: t.project_id, contractor: t.contractor_id }))];
  if (active && !all.some((t) => t.project === active.project && t.contractor === active.contractor)) all.unshift(active);

  async function send() {
    if (sending) return;
    setSending(true); setErr(null);
    try {
      const paths: string[] = [];
      for (const f of files) paths.push(await uploadThreadImage(sb!, active!.project, active!.contractor, f));
      await sendMessage(sb!, userId!, active!.project, active!.contractor, text, paths);
      setText(""); setFiles([]); await loadMsgs(); await loadThreads();
    } catch (e) { setErr((e as Error).message); } finally { setSending(false); }
  }
  return (
    <>
      <PageHeader title="הודעות" subtitle="שיחות בין בעלי נכסים לקבלנים, לפי פרויקט." />
      {err && <Notice tone="danger" className="mb-3">{err}</Notice>}
      {!all.length ? <EmptyState title="אין שיחות עדיין" text={role === "contractor" ? "פתחו בקשה והשתמשו ב״שאלה לבעל הנכס״." : "בהשוואת הצעות אפשר לשלוח הודעה לקבלן שהגיש הצעה."} /> : (
        <div className="grid gap-4 md:grid-cols-[260px_1fr]">
          <Card className="p-2"><ul>{all.map((t) => <li key={t.project + t.contractor}><button onClick={() => setActive(t)} className={cn("w-full rounded-lg px-3 py-2 text-start text-sm", active?.project === t.project && active.contractor === t.contractor ? "bg-brand-50 font-bold text-brand-700" : "hover:bg-slate-50")}>{label(t)}</button></li>)}</ul></Card>
          <Card className="flex min-h-[420px] flex-col">
            {!active ? <p className="m-auto text-sm text-slate-500">בחרו שיחה</p> : (<>
              <div className="flex-1 space-y-2 overflow-y-auto" aria-live="polite" data-testid="messages">{msgs.length === 0 && <p className="text-sm text-slate-400">אין הודעות עדיין</p>}{msgs.map((m) => <div key={m.id} className={cn("max-w-[80%] rounded-2xl px-3 py-2 text-sm", m.sender_id === userId ? "ms-auto bg-brand text-on-brand" : "bg-slate-100")}>{m.body}{m.images.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{m.images.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer"><img src={u} alt="תמונה שצורפה להודעה" className="h-28 w-28 rounded-lg object-cover" /></a>)}</div>}<p className="mt-0.5 text-[10px] opacity-70">{new Date(m.created_at).toLocaleString("he-IL")}</p></div>)}<div ref={end} /></div>
              {files.length > 0 && <ul className="mt-2 flex flex-wrap gap-1 text-xs">{files.map((f, i) => <li key={i} className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5">📷 {f.name.slice(0, 24)}<button type="button" aria-label={`הסרת ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>✕</button></li>)}</ul>}
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
                <label className="inline-flex h-10 cursor-pointer items-center rounded-xl border border-slate-200 px-3 text-sm hover:bg-slate-50" title="צירוף תמונה"><span aria-hidden>📎</span><span className="sr-only">צירוף תמונה</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" data-testid="msg-image" disabled={sending} onChange={(e) => { const picked = [...(e.target.files ?? [])]; e.target.value = ""; setFiles((cur) => [...cur, ...picked].slice(0, MAX_MESSAGE_IMAGES)); }} /></label>
                <Input aria-label="הודעה" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="כתבו הודעה…" /><Button type="submit" disabled={sending || (!text.trim() && !files.length)}>{sending ? "שולח…" : "שליחה"}</Button></form>
              <p className="mt-1 text-[11px] text-slate-400">אל תשתפו כתובת מדויקת או פרטים אישיים לפני שהחלטתם לעבוד יחד. תמונות (עד 4 להודעה) נראות רק לשני הצדדים בשיחה, ולכן שתפו רק מה שנחוץ.</p></>)}
          </Card>
        </div>)}
    </>
  );
}
export default function Page() { return <Suspense fallback={<Spinner />}><Chat /></Suspense>; }
