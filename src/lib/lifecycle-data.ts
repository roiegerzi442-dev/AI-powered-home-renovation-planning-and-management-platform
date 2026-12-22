/* eslint-disable @typescript-eslint/no-explicit-any */
import type { SupabaseClient } from "@supabase/supabase-js";
import { compressImage, PHOTO_TYPES, validateUpload } from "./files";
import type { RequestPayload } from "./authz";

const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };
const ext = (name: string) => (name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
const signed = async (sb: SupabaseClient, bucket: string, paths: string[]): Promise<Map<string, string>> => {
  const m = new Map<string, string>();
  if (!paths.length) return m;
  const { data } = await sb.storage.from(bucket).createSignedUrls(paths, 3600);
  for (const d of data ?? []) if (d.path && d.signedUrl) m.set(d.path, d.signedUrl);
  return m;
};

// ───── accepted projects (contractor) ─────
export type AcceptedProject = {
  project_id: string; quote_id: string; status: string; accepted_at: string; area: string | null; payload: RequestPayload | null;
  start_date: string | null; end_date: string | null; milestones: { id: string; title: string; due_date: string | null; done: boolean }[];
};
export async function listAcceptedProjects(sb: SupabaseClient): Promise<AcceptedProject[]> {
  const { data, error } = await sb.rpc("contractor_projects");
  fail("טעינת פרויקטים שאושרו", error);
  return (data ?? []) as AcceptedProject[];
}

// ───── portfolio (public to signed-in users) ─────
export type PortfolioItem = { id: string; contractor_id: string; storage_path: string; caption: string | null; url: string };
export async function listPortfolio(sb: SupabaseClient, contractorId: string): Promise<PortfolioItem[]> {
  const { data, error } = await sb.from("contractor_portfolio").select("*").eq("contractor_id", contractorId).order("created_at", { ascending: false });
  fail("טעינת תיק עבודות", error);
  const urls = await signed(sb, "contractor-portfolio", (data ?? []).map((d: any) => d.storage_path));
  return (data ?? []).map((d: any) => ({ ...d, url: urls.get(d.storage_path) ?? "" }));
}
export async function addPortfolioPhoto(sb: SupabaseClient, uid: string, file: File, caption: string) {
  const v = validateUpload(file, PHOTO_TYPES, 12 * 1024 * 1024); if (!v.ok) throw new Error(v.error);
  const blob = await compressImage(file);
  const path = `${uid}/${crypto.randomUUID()}.jpg`;
  fail("העלאת תמונה", (await sb.storage.from("contractor-portfolio").upload(path, blob, { contentType: "image/jpeg" })).error);
  const { error } = await sb.from("contractor_portfolio").insert({ contractor_id: uid, storage_path: path, caption: caption.trim().slice(0, 200) || null });
  if (error) { await sb.storage.from("contractor-portfolio").remove([path]); fail("שמירת תמונה (עד 12 תמונות)", error); }
}
export async function deletePortfolioPhoto(sb: SupabaseClient, item: PortfolioItem) {
  fail("מחיקת תמונה", (await sb.from("contractor_portfolio").delete().eq("id", item.id)).error);
  await sb.storage.from("contractor-portfolio").remove([item.storage_path]);
}

// ───── optional documents (own + admin only) ─────
export const DOC_KIND_LABEL: Record<string, string> = { license: "רישיון", insurance: "ביטוח", certificate: "תעודת הסמכה", other: "אחר" };
export type ContractorDoc = { id: string; contractor_id: string; kind: string; title: string; storage_path: string; url: string };
export async function listDocuments(sb: SupabaseClient, contractorId: string): Promise<ContractorDoc[]> {
  const { data, error } = await sb.from("contractor_documents").select("*").eq("contractor_id", contractorId).order("created_at", { ascending: false });
  fail("טעינת מסמכים", error);
  const urls = await signed(sb, "contractor-docs", (data ?? []).map((d: any) => d.storage_path));
  return (data ?? []).map((d: any) => ({ ...d, url: urls.get(d.storage_path) ?? "" }));
}
export async function addDocument(sb: SupabaseClient, uid: string, file: File, kind: string, title: string) {
  if (!["image/png", "image/jpeg", "application/pdf"].includes(file.type)) throw new Error("סוג הקובץ אינו נתמך (PDF, PNG או JPG)");
  if (file.size > 10 * 1024 * 1024) throw new Error("הקובץ גדול מדי (עד 10MB)");
  if (!title.trim()) throw new Error("יש להזין שם למסמך");
  const path = `${uid}/${crypto.randomUUID()}.${ext(file.name)}`;
  fail("העלאת מסמך", (await sb.storage.from("contractor-docs").upload(path, file, { contentType: file.type })).error);
  const { error } = await sb.from("contractor_documents").insert({ contractor_id: uid, kind, title: title.trim().slice(0, 120), storage_path: path });
  if (error) { await sb.storage.from("contractor-docs").remove([path]); fail("שמירת מסמך (עד 10 מסמכים)", error); }
}
export async function deleteDocument(sb: SupabaseClient, d: ContractorDoc) {
  fail("מחיקת מסמך", (await sb.from("contractor_documents").delete().eq("id", d.id)).error);
  await sb.storage.from("contractor-docs").remove([d.storage_path]);
}

// ───── reviews (verified by construction: only completed projects, only the selected contractor; enforced by RLS) ─────
export type Review = { id: string; project_id: string; contractor_id: string; rating: number; body: string | null; created_at: string };
export async function listReviews(sb: SupabaseClient, contractorId: string): Promise<Review[]> {
  const { data, error } = await sb.from("reviews").select("*").eq("contractor_id", contractorId).order("created_at", { ascending: false });
  fail("טעינת ביקורות", error);
  return (data ?? []) as Review[];
}
export async function getMyReview(sb: SupabaseClient, projectId: string): Promise<Review | null> {
  const { data, error } = await sb.from("reviews").select("*").eq("project_id", projectId).maybeSingle();
  fail("טעינת ביקורת", error);
  return (data as Review) ?? null;
}
export async function saveReview(sb: SupabaseClient, projectId: string, contractorId: string, rating: number, body: string, existing: boolean) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("יש לבחור דירוג בין 1 ל-5");
  const text = body.trim().slice(0, 1000) || null;
  fail("שמירת ביקורת", existing
    ? (await sb.from("reviews").update({ rating, body: text }).eq("project_id", projectId)).error
    : (await sb.from("reviews").insert({ project_id: projectId, contractor_id: contractorId, rating, body: text })).error);
}

// ───── message images ─────
export const MAX_MESSAGE_IMAGES = 4;
export async function uploadThreadImage(sb: SupabaseClient, projectId: string, contractorId: string, file: File): Promise<string> {
  const v = validateUpload(file, PHOTO_TYPES, 12 * 1024 * 1024); if (!v.ok) throw new Error(v.error);
  const blob = await compressImage(file);
  const path = `${projectId}/${contractorId}/${crypto.randomUUID()}.jpg`;
  fail("העלאת תמונה", (await sb.storage.from("message-images").upload(path, blob, { contentType: "image/jpeg" })).error);
  return path;
}
export const threadImageUrls = (sb: SupabaseClient, paths: string[]) => signed(sb, "message-images", paths);

// ───── email preference ─────
export async function getEmailPref(sb: SupabaseClient, uid: string): Promise<boolean> {
  const { data, error } = await sb.from("profiles").select("email_notifications").eq("id", uid).maybeSingle();
  fail("טעינת העדפות", error);
  return data?.email_notifications !== false;
}
export async function setEmailPref(sb: SupabaseClient, uid: string, on: boolean) {
  fail("עדכון העדפות", (await sb.from("profiles").update({ email_notifications: on }).eq("id", uid)).error);
}
