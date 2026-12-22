import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_MESSAGE_IMAGES, threadImageUrls } from "./lifecycle-data";
import type { RequestPayload } from "./authz";
import type { Quote, QuoteItem } from "./schemas";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Marketplace data access. Authorization is enforced by Postgres RLS (see 0006_marketplace.sql), never by this code.
const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };

export type Contractor = { id: string; business_name: string; description: string | null; experience_years: number | null; service_areas: string[]; verified: boolean; specialties: string[] };
export type OpenRequest = { id: string; project_id: string; area: string; status: string; created_at: string; payload: RequestPayload };
export type AppNotification = { id: string; kind: string; payload: Record<string, string>; read: boolean; created_at: string };
export type Thread = { project_id: string; contractor_id: string; last: string; lastAt: string };
export type Message = { id: string; sender_id: string; body: string; created_at: string; attachments: string[]; images: string[] };

export async function getContractor(sb: SupabaseClient, uid: string): Promise<Contractor | null> {
  const { data, error } = await sb.from("contractors").select("*, contractor_specialties(category)").eq("id", uid).maybeSingle();
  fail("טעינת פרופיל קבלן", error);
  return data ? { ...data, service_areas: data.service_areas ?? [], specialties: (data.contractor_specialties ?? []).map((s: any) => s.category) } : null;
}

export async function saveContractor(sb: SupabaseClient, uid: string, p: { business_name: string; description: string; experience_years: number | null; service_areas: string[]; specialties: string[] }, _exists?: boolean) {
  const row = { business_name: p.business_name, description: p.description || null, experience_years: p.experience_years, service_areas: p.service_areas };
  // Update first; insert only if no row exists. A duplicate-key on insert means the row already exists (double click / stale state) → update.
  const upd = await sb.from("contractors").update(row).eq("id", uid).select("id");
  fail("שמירת פרופיל", upd.error);
  if (!upd.data?.length) {
    const ins = await sb.from("contractors").insert({ id: uid, ...row });
    if (ins.error?.code === "23505") fail("שמירת פרופיל", (await sb.from("contractors").update(row).eq("id", uid)).error);
    else fail("שמירת פרופיל", ins.error);
  }
  fail("עדכון תחומים", (await sb.from("contractor_specialties").delete().eq("contractor_id", uid)).error);
  if (p.specialties.length) fail("שמירת תחומים", (await sb.from("contractor_specialties").insert(p.specialties.map((category) => ({ contractor_id: uid, category })))).error);
}

export async function listOpenRequests(sb: SupabaseClient): Promise<OpenRequest[]> {
  const { data, error } = await sb.from("quote_requests").select("id, project_id, area, status, created_at, payload").eq("status", "open").order("created_at", { ascending: false });
  fail("טעינת בקשות", error);
  return (data ?? []) as OpenRequest[];
}

export async function getRequest(sb: SupabaseClient, id: string): Promise<OpenRequest | null> {
  const { data, error } = await sb.from("quote_requests").select("id, project_id, area, status, created_at, payload").eq("id", id).maybeSingle();
  fail("טעינת בקשה", error);
  return (data as OpenRequest) ?? null;
}

export async function photoUrls(sb: SupabaseClient, paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const { data } = await sb.storage.from("project-photos").createSignedUrls(paths, 3600);
  return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
}

export async function getProjectRequest(sb: SupabaseClient, projectId: string): Promise<{ id: string; status: string } | null> {
  const { data, error } = await sb.from("quote_requests").select("id, status").eq("project_id", projectId).order("created_at", { ascending: false }).limit(1);
  fail("טעינת בקשה", error);
  return data?.[0] ?? null;
}

export async function publishRequest(sb: SupabaseClient, projectId: string, payload: RequestPayload) {
  fail("פרסום בקשה", (await sb.from("quote_requests").insert({ project_id: projectId, area: payload.area, categories: payload.categories, payload, share_floor_plan: false, status: "open" })).error);
}
export async function closeRequest(sb: SupabaseClient, requestId: string) { fail("סגירת בקשה", (await sb.from("quote_requests").update({ status: "closed" }).eq("id", requestId)).error); }

export type ContractorQuoteRow = { id: string; request_id: string | null; project_id: string; status: string; total: number; updated: string; quote: Quote };

const mapQuote = (q: any, uid: string): Quote => ({
  id: q.id, contractorName: "אני", source: "marketplace", contractorId: uid, verifiedContractor: false, vat: q.vat, warrantyMonths: q.warranty_months, paymentTerms: q.payment_terms ?? "", durationDays: q.duration_days,
  exclusions: q.exclusions ?? [], validUntil: q.valid_until, notes: q.notes ?? "",
  items: (q.quote_items ?? []).map((i: any): QuoteItem => ({ id: i.id, boqKey: i.boq_key, description: i.description, totalAgorot: Number(i.total_agorot), materialsAgorot: i.materials_agorot ?? undefined, laborAgorot: i.labor_agorot ?? undefined, spec: i.spec ?? undefined, unclear: i.unclear ?? undefined, note: i.note ?? undefined })),
});

export async function listMyQuotes(sb: SupabaseClient, uid: string): Promise<ContractorQuoteRow[]> {
  const { data, error } = await sb.from("quotes").select("*, quote_items(*)").eq("contractor_id", uid).order("created_at", { ascending: false });
  fail("טעינת הצעות", error);
  return (data ?? []).map((q: any) => { const quote = mapQuote(q, uid); return { id: q.id, request_id: q.quote_request_id, project_id: q.project_id, status: q.status, total: quote.items.reduce((s, i) => s + i.totalAgorot, 0), updated: q.created_at, quote }; });
}

/** Creates or updates the contractor's quote for a request (one quote per request). */
export async function saveContractorQuote(sb: SupabaseClient, uid: string, req: OpenRequest, q: Quote, status: "draft" | "submitted", existingId: string | null) {
  const id = existingId ?? globalThis.crypto.randomUUID();
  const row = { id, quote_request_id: req.id, project_id: req.project_id, contractor_id: uid, status, vat: q.vat, warranty_months: q.warrantyMonths, duration_days: q.durationDays, payment_terms: q.paymentTerms, exclusions: q.exclusions, valid_until: q.validUntil, notes: q.notes };
  fail("שמירת הצעה", (await sb.from("quotes").upsert(row)).error);
  fail("עדכון פריטים", (await sb.from("quote_items").delete().eq("quote_id", id)).error);
  if (q.items.length) fail("שמירת פריטים", (await sb.from("quote_items").insert(q.items.map((i) => ({ quote_id: id, boq_key: i.boqKey, description: i.description, total_agorot: i.totalAgorot, materials_agorot: i.materialsAgorot ?? null, labor_agorot: i.laborAgorot ?? null, spec: i.spec ?? null, unclear: i.unclear ?? false, note: i.note ?? null })))).error);
  return id;
}

export async function listNotifications(sb: SupabaseClient): Promise<AppNotification[]> {
  const { data, error } = await sb.from("notifications").select("*").order("created_at", { ascending: false }).limit(50);
  fail("טעינת התראות", error);
  return (data ?? []) as AppNotification[];
}
export async function markAllRead(sb: SupabaseClient, uid: string) { fail("עדכון התראות", (await sb.from("notifications").update({ read: true }).eq("user_id", uid).eq("read", false)).error); }

export async function listThreads(sb: SupabaseClient): Promise<Thread[]> {
  const { data, error } = await sb.from("messages").select("project_id, contractor_id, body, attachments, created_at").order("created_at", { ascending: false });
  fail("טעינת שיחות", error);
  const seen = new Map<string, Thread>();
  for (const m of data ?? []) { const k = `${m.project_id}|${m.contractor_id}`; if (!seen.has(k)) seen.set(k, { project_id: m.project_id, contractor_id: m.contractor_id, last: m.body || (m.attachments?.length ? "📷 תמונה" : ""), lastAt: m.created_at }); }
  return [...seen.values()];
}
export async function listMessages(sb: SupabaseClient, projectId: string, contractorId: string): Promise<Message[]> {
  const { data, error } = await sb.from("messages").select("id, sender_id, body, attachments, created_at").eq("project_id", projectId).eq("contractor_id", contractorId).order("created_at");
  fail("טעינת הודעות", error);
  const rows = (data ?? []) as any[];
  const urls = await threadImageUrls(sb, rows.flatMap((m) => m.attachments ?? []));
  return rows.map((m) => ({ ...m, attachments: m.attachments ?? [], images: (m.attachments ?? []).map((a: string) => urls.get(a)).filter(Boolean) as string[] }));
}
export async function sendMessage(sb: SupabaseClient, uid: string, projectId: string, contractorId: string, body: string, attachments: string[] = []) {
  const text = body.trim();
  if (!text && !attachments.length) throw new Error("ההודעה ריקה");
  if (text.length > 2000) throw new Error("ההודעה ארוכה מדי (עד 2000 תווים)");
  if (attachments.length > MAX_MESSAGE_IMAGES) throw new Error(`אפשר לצרף עד ${MAX_MESSAGE_IMAGES} תמונות להודעה`);
  fail("שליחת הודעה", (await sb.from("messages").insert({ project_id: projectId, sender_id: uid, contractor_id: contractorId, body: text, attachments })).error);
}
export async function contractorNames(sb: SupabaseClient, ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const { data } = await sb.from("contractors").select("id, business_name").in("id", ids);
  return Object.fromEntries((data ?? []).map((c: any) => [c.id, c.business_name]));
}

export async function listAllContractors(sb: SupabaseClient): Promise<Contractor[]> {
  const { data, error } = await sb.from("contractors").select("*, contractor_specialties(category)").order("business_name");
  fail("טעינת קבלנים", error);
  return (data ?? []).map((c: any) => ({ ...c, service_areas: c.service_areas ?? [], specialties: (c.contractor_specialties ?? []).map((s: any) => s.category) }));
}
export async function setVerified(sb: SupabaseClient, id: string, v: boolean) { fail("עדכון אימות", (await sb.rpc("admin_set_verified", { cid: id, v })).error); }
