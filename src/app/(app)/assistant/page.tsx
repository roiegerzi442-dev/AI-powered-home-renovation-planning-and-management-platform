"use client";
import { useState } from "react";
import { useStore } from "@/components/store";
import { Badge, Button, Card, EmptyState, Input, Notice, PageHeader, Select } from "@/components/ui";
import { BASIS_LABEL, EXAMPLES, answerQuestion, type AssistantAnswer } from "@/lib/assistant";

export default function AssistantPage() {
  const { state } = useStore();
  const [pid, setPid] = useState(state.projects[0]?.id ?? "");
  const [q, setQ] = useState("");
  const [log, setLog] = useState<{ q: string; a: AssistantAnswer }[]>([]);
  const project = state.projects.find((p) => p.id === pid);
  const ask = (text: string) => { if (!project || !text.trim()) return; setLog([...log, { q: text, a: answerQuestion(text, project, state.properties.find((p) => p.id === project.propertyId)) }]); setQ(""); };
  return (
    <>
      <PageHeader title="עוזר פרויקט" subtitle="עונה על שאלות מתוך נתוני הפרויקט שלכם. מבוסס כללים, ללא AI, ולא שולח שום מידע החוצה." />
      {!state.projects.length ? <EmptyState title="אין פרויקטים" text="צרו פרויקט כדי לשאול עליו שאלות." /> : (
        <div className="max-w-3xl space-y-4">
          <Select aria-label="פרויקט" value={pid} onChange={(e) => { setPid(e.target.value); setLog([]); }}>{state.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
          <Notice tone="info">כל שורה מסומנת: <b>מנתוני הפרויקט</b> (מחושב ממידות וכמויות), <b>הנחה</b> (תלוי בהנחות ובנתוני דמו), או <b>הצעה</b> (עצה, לא עובדה).</Notice>
          <div className="flex flex-wrap gap-2">{EXAMPLES.map((e) => <button key={e} className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100" onClick={() => ask(e)}>{e}</button>)}</div>
          <div className="space-y-3" aria-live="polite" data-testid="assistant-log">{log.map((m, i) => (
            <Card key={i}><p className="mb-2 font-bold">{m.q}</p><ul className="space-y-1.5 text-sm">{m.a.lines.map((l, n) => <li key={n} className="flex gap-2"><Badge tone={l.basis === "verified" ? "success" : l.basis === "assumption" ? "warning" : "brand"} className="shrink-0 self-start">{BASIS_LABEL[l.basis]}</Badge><span>{l.text}</span></li>)}</ul></Card>))}</div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(q); }}><Input aria-label="שאלה" value={q} onChange={(e) => setQ(e.target.value)} placeholder="שאלו על העלות, הכמויות, התקציב או ההצעות…" /><Button type="submit" disabled={!q.trim()}>שאלה</Button></form>
        </div>)}
    </>
  );
}
