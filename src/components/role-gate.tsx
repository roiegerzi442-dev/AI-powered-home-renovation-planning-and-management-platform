"use client";
import Link from "next/link";
import { useStore, type Role } from "./store";
import { Card, Notice, Spinner } from "./ui";

/** UX-only gate. Real authorization is enforced by Postgres RLS; this just avoids showing screens that cannot work. */
export function RoleGate({ need, children }: { need: Role; children: React.ReactNode }) {
  const { ready, mode, role } = useStore();
  if (!ready) return <Spinner />;
  if (mode !== "cloud") return <Card className="max-w-xl space-y-3"><Notice tone="info" title="נדרשת התחברות">המסך הזה פועל רק עם חשבון אמיתי (לא במצב הדגמה). <Link className="underline" href={need === "contractor" ? "/register?role=contractor" : "/login"}>{need === "contractor" ? "הרשמה כקבלן" : "התחברות"}</Link></Notice></Card>;
  if (role === null) return <Spinner />;
  if (role !== need && !(need === "owner" && role === "admin")) return <Notice tone="warning">המסך הזה מיועד ל{need === "contractor" ? "קבלנים" : need === "admin" ? "מנהלי מערכת" : "בעלי נכסים"}. סוג החשבון שלך אינו מתאים.</Notice>;
  return <>{children}</>;
}
