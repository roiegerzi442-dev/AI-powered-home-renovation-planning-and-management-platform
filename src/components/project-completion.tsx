"use client";
import { useEffect, useState } from "react";
import { useStore } from "./store";
import { Button, Card, CardTitle, Notice, Select, Textarea } from "./ui";
import { getSupabase } from "@/lib/supabase/client";
import { getMyReview, saveReview, type Review } from "@/lib/lifecycle-data";
import { selectedQuote } from "@/lib/project-finance";
import type { Project } from "@/lib/schemas";

/** Close a project (saved to the property's renovation history, contractor notified) and rate the contractor afterwards. */
export function ProjectCompletion({ project }: { project: Project }) {
  const { run, mode } = useStore();
  const quote = selectedQuote(project);
  const done = project.status === "done";
  const marketplaceContractor = quote?.source === "marketplace" && quote.contractorId ? quote.contractorId : null;
  return (
    <Card>
      <CardTitle>סיום פרויקט</CardTitle>
      {!done ? (<>
        <p className="mb-3 text-sm text-slate-600">כשהעבודה הסתיימה אפשר לסגור את הפרויקט. הוא יישמר בהיסטוריית השיפוצים של הנכס{marketplaceContractor ? ", והקבלן יקבל התראה, ואז תוכלו גם לדרג אותו" : ""}. הצילום מידות והחשבוניות נשארים כפי שהיו.</p>
        {!quote && <Notice tone="warning" className="mb-3">לא נבחרה הצעה בפרויקט. אפשר לסגור אותו בכל זאת, אך ההיסטוריה לא תכלול קבלן.</Notice>}
        <Button onClick={() => { if (window.confirm("לסמן את הפרויקט כהושלם?")) run((r) => r.updateProject(project.id, { status: "done", completedAt: new Date().toISOString() })); }}>סימון הפרויקט כהושלם</Button>
      </>) : (<>
        <Notice tone="success" className="mb-3">הפרויקט הושלם ונשמר בהיסטוריית הנכס.</Notice>
        <Button variant="ghost" onClick={() => run((r) => r.updateProject(project.id, { status: "active", completedAt: undefined }))}>פתיחה מחדש</Button>
        {mode === "cloud" && marketplaceContractor && <ReviewForm projectId={project.id} contractorId={marketplaceContractor} contractorName={quote!.contractorName} />}
      </>)}
    </Card>
  );
}

function ReviewForm({ projectId, contractorId, contractorName }: { projectId: string; contractorId: string; contractorName: string }) {
  const sb = getSupabase();
  const [existing, setExisting] = useState<Review | null | undefined>(undefined);
  const [rating, setRating] = useState("5");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  useEffect(() => { if (sb) getMyReview(sb, projectId).then((r) => { setExisting(r); if (r) { setRating(String(r.rating)); setBody(r.body ?? ""); } }).catch((e: Error) => { setExisting(null); setMsg({ tone: "danger", text: e.message }); }); }, [sb, projectId]);
  if (existing === undefined) return null;
  return (
    <div className="mt-4 border-t border-slate-200 pt-4">
      <h4 className="mb-2 font-bold">דירוג הקבלן: {contractorName}</h4>
      <p className="mb-2 text-xs text-slate-500">הביקורת מוצגת בפרופיל הקבלן כביקורת מאומתת: רק בעל פרויקט שהושלם דרך המערכת יכול לכתוב אותה. כתבו על העבודה ולא על אדם.</p>
      {msg && <Notice tone={msg.tone} className="mb-2">{msg.text}</Notice>}
      <div className="grid gap-2 sm:max-w-md">
        <Select aria-label="דירוג" value={rating} onChange={(e) => setRating(e.target.value)}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}</Select>
        <Textarea aria-label="תוכן הביקורת" maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="איך היה? (אופציונלי)" />
        <Button variant="secondary" onClick={async () => { try { await saveReview(sb!, projectId, contractorId, Number(rating), body, !!existing); setExisting(await getMyReview(sb!, projectId)); setMsg({ tone: "success", text: "הביקורת נשמרה" }); } catch (e) { setMsg({ tone: "danger", text: (e as Error).message }); } }}>{existing ? "עדכון ביקורת" : "שליחת ביקורת"}</Button>
      </div>
    </div>
  );
}
