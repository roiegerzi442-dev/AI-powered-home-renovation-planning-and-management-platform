"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { Button, Card, LinkButton, Notice, PageHeader, Spinner } from "@/components/ui";

type Info = { email: string; role: string | null; name: string | null };
const ROLE: Record<string, string> = { owner: "בעל נכס", contractor: "קבלן", admin: "מנהל מערכת" };

export default function AccountPage() {
  const sb = getSupabase();
  const router = useRouter();
  const [info, setInfo] = useState<Info | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      if (!sb) { setInfo(null); return; }
      const { data } = await sb.auth.getUser();
      if (!data.user) { setInfo(null); return; }
      const { data: prof, error } = await sb.from("profiles").select("role, full_name").eq("id", data.user.id).maybeSingle();
      if (error) setErr(`לא ניתן לקרוא את הפרופיל (${error.code ?? ""} ${error.message}).`);
      else if (!prof) setErr("לא נמצאה שורת פרופיל למשתמש הזה. ייתכן שנרשמתם לפני הרצת migration 0002.");
      setInfo({ email: data.user.email ?? "", role: prof?.role ?? null, name: prof?.full_name ?? null });
    })();
  }, [sb]);
  if (info === undefined) return <Spinner />;
  return (
    <>
      <PageHeader title="החשבון שלי" />
      {!info ? <Card className="space-y-3"><Notice tone="info">לא מחוברים. {sb ? "" : "שירות האימות אינו מוגדר."}</Notice><LinkButton href="/login">להתחברות</LinkButton></Card> : (
        <Card className="max-w-md space-y-3">
          {err && <Notice tone="warning">{err}</Notice>}
          <p><span className="text-slate-500">אימייל: </span><b dir="ltr">{info.email}</b></p>
          <p><span className="text-slate-500">שם: </span><b>{info.name ?? "—"}</b></p>
          <p><span className="text-slate-500">סוג חשבון: </span><b data-testid="account-role">{info.role ? ROLE[info.role] : "—"}</b></p>
          <Notice tone="info">נכון לעכשיו הנכסים והפרויקטים עדיין נשמרים בדפדפן בלבד (הדגמה). חיבורם למסד הנתונים הוא הצעד הבא.</Notice>
          <Button variant="secondary" onClick={async () => { await sb!.auth.signOut(); router.push("/login"); }}>התנתקות</Button>
        </Card>)}
    </>
  );
}
