import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { processNotifications, type QueueDeps } from "@/lib/email-queue";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Sends queued notification emails. Called by a Supabase Database Webhook (INSERT on public.notifications) for near-instant
 * delivery and/or by Vercel Cron as a safety net. SERVER-ONLY secrets: SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, NOTIFY_SECRET.
 * The service-role key is never exposed to the browser (no NEXT_PUBLIC_ prefix).
 */
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function handle(req: Request) {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, RESEND_API_KEY: resend, EMAIL_FROM: from, NOTIFY_SECRET: secret } = process.env;
  if (!url || !key || !resend || !from || !secret) return NextResponse.json({ error: "שליחת מיילים אינה מוגדרת בסביבה זו" }, { status: 503 });
  const given = req.headers.get("x-notify-secret") ?? (req.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "");
  if (!given || !same(given, secret)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const appUrl = process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  if (!appUrl) return NextResponse.json({ error: "APP_URL לא מוגדר" }, { status: 503 });
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const deps: QueueDeps = {
    fetchUnsent: async (kinds, limit) => {
      const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
      const { data, error } = await sb.from("notifications").select("id, user_id, kind, payload").is("emailed_at", null).in("kind", [...kinds]).gte("created_at", since).order("created_at").limit(limit);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    claim: async (id) => { const { data } = await sb.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", id).is("emailed_at", null).select("id"); return !!data?.length; },
    release: async (id) => { await sb.from("notifications").update({ emailed_at: null }).eq("id", id); },
    recipient: async (userId) => {
      const [{ data: prof }, { data: u }] = await Promise.all([sb.from("profiles").select("email_notifications").eq("id", userId).maybeSingle(), sb.auth.admin.getUserById(userId)]);
      return { email: u?.user?.email ?? null, optedIn: prof?.email_notifications !== false };
    },
    send: async (to, mail) => {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to, subject: mail.subject, text: mail.text, html: mail.html }), signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`email provider ${r.status}`);
    },
  };
  try { return NextResponse.json(await processNotifications(deps, appUrl)); }
  catch { return NextResponse.json({ error: "העיבוד נכשל" }, { status: 500 }); }
}
export const POST = handle;
export const GET = handle; // Vercel Cron issues GET
