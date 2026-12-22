import type { SavedInvoice } from "../invoice";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Property, Room } from "../schemas";

/**
 * Cloud persistence for properties + rooms (Phase 2, slice 1). Access control is enforced by Postgres RLS,
 * not by this code. Plan IMAGES are not stored yet (private Storage comes later); only plan dimensions are.
 * Projects/quotes are still local-only in this slice.
 */
export const PLAN_BUCKET = "floor-plans";
export const PHOTO_BUCKET = "project-photos";
const PHOTO_MIMES = ["image/png", "image/jpeg", "image/webp"];
const DEFAULT_PLAN: Property["plan"] = { widthM: 12.5, heightM: 10, source: "none", calibrated: false };

/** Best-effort removal of every file under a folder (data deletion). */
export async function removeFolder(sb: SupabaseClient, bucket: string, prefix: string) {
  const { data } = await sb.storage.from(bucket).list(prefix);
  if (data?.length) await sb.storage.from(bucket).remove(data.map((f) => `${prefix}/${f.name}`));
}

const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };

export async function loadProperties(sb: SupabaseClient): Promise<Property[]> {
  const { data: props, error } = await sb.from("properties").select("*").order("created_at");
  fail("טעינת נכסים", error);
  if (!props?.length) return [];
  const ids = props.map((p) => p.id);
  const [{ data: plans, error: e2 }, { data: rooms, error: e3 }] = await Promise.all([
    sb.from("floor_plans").select("*").in("property_id", ids),
    sb.from("rooms").select("*, room_measurements(*), room_openings(*)").in("property_id", ids),
  ]);
  fail("טעינת תכניות", e2); fail("טעינת חדרים", e3);
  const out = props.map((p): Property => {
    const plan = plans?.find((x) => x.property_id === p.id);
    return {
      id: p.id, name: p.name, address: p.address, city: p.city, type: p.property_type, floor: p.floor ?? 0, totalAreaSqm: Number(p.total_area_sqm),
      roomsCount: Number(p.rooms_count ?? 1), constructionYear: p.construction_year ?? 2000, defaultCeilingHeightM: Number(p.default_ceiling_height_m ?? 2.6),
      plan: plan ? { widthM: Number(plan.width_m), heightM: Number(plan.height_m), source: plan.storage_path ? "upload" : "none", calibrated: !!plan.calibrated, storagePath: plan.storage_path || undefined, mimeType: plan.mime_type && plan.mime_type !== "none" ? plan.mime_type : undefined, fileName: plan.storage_path ? String(plan.storage_path).split("/").pop() : undefined } : DEFAULT_PLAN,
      rooms: (rooms ?? []).filter((r) => r.property_id === p.id).map((r): Room => {
        const m = [...(r.room_measurements ?? [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
        return {
          id: r.id, propertyId: p.id, name: r.name, type: r.room_type, polygon: r.polygon, ceilingHeightM: Number(r.ceiling_height_m),
          lengthM: Number(m?.length_m ?? 1), widthM: Number(m?.width_m ?? 1), areaSqm: Number(m?.area_sqm ?? 1), perimeterM: Number(m?.perimeter_m ?? 4),
          openings: (r.room_openings ?? []).map((o: { id: string; kind: "door" | "window"; width_m: number; height_m: number }) => ({ id: o.id, kind: o.kind, widthM: Number(o.width_m), heightM: Number(o.height_m) })),
          infrastructureNotes: r.infrastructure_notes ?? "", photos: [], history: [], verification: r.verification,
        };
      }),
      history: [], documents: [],
    };
  });
  // Short-lived signed URLs (1h) for image plans; the bucket is private so there is no public URL.
  await Promise.all(out.filter((p) => p.plan.storagePath && p.plan.mimeType?.startsWith("image/")).map(async (p) => {
    const { data } = await sb.storage.from(PLAN_BUCKET).createSignedUrl(p.plan.storagePath!, 3600);
    if (data?.signedUrl) p.plan.imageDataUrl = data.signedUrl;
  }));
  return out;
}

async function saveRoom(sb: SupabaseClient, r: Room) {
  const { error } = await sb.from("rooms").upsert({ id: r.id, property_id: r.propertyId, name: r.name, room_type: r.type, polygon: r.polygon, ceiling_height_m: r.ceilingHeightM, infrastructure_notes: r.infrastructureNotes, verification: r.verification });
  fail("שמירת חדר", error);
  fail("עדכון מידות", (await sb.from("room_measurements").delete().eq("room_id", r.id)).error);
  fail("שמירת מידות", (await sb.from("room_measurements").insert({ room_id: r.id, length_m: r.lengthM, width_m: r.widthM, area_sqm: r.areaSqm, perimeter_m: r.perimeterM, source: r.verification === "verified" ? "verified" : "manual" })).error);
  fail("עדכון פתחים", (await sb.from("room_openings").delete().eq("room_id", r.id)).error);
  if (r.openings.length) fail("שמירת פתחים", (await sb.from("room_openings").insert(r.openings.map((o) => ({ room_id: r.id, kind: o.kind, width_m: o.widthM, height_m: o.heightM })))).error);
}

async function saveProperty(sb: SupabaseClient, userId: string, p: Property) {
  const { error } = await sb.from("properties").upsert({ id: p.id, owner_id: userId, name: p.name, address: p.address, city: p.city, property_type: p.type, floor: p.floor, total_area_sqm: p.totalAreaSqm, rooms_count: p.roomsCount, construction_year: p.constructionYear, default_ceiling_height_m: p.defaultCeilingHeightM, updated_at: new Date().toISOString() });
  fail("שמירת נכס", error);
  fail("עדכון תכנית", (await sb.from("floor_plans").delete().eq("property_id", p.id)).error);
  fail("שמירת תכנית", (await sb.from("floor_plans").insert({ property_id: p.id, storage_path: p.plan.storagePath ?? "", mime_type: p.plan.mimeType ?? "none", width_m: p.plan.widthM, height_m: p.plan.heightM, calibrated: p.plan.calibrated })).error);
}

const sig = (x: unknown) => JSON.stringify(x);
const roomSig = (r: Room) => sig({ ...r, openings: r.openings.map((o) => [o.kind, o.widthM, o.heightM]) });
const propSig = (p: Property) => sig({ ...p, rooms: undefined, history: undefined, documents: undefined, plan: { ...p.plan, imageDataUrl: undefined } });

/** Writes only what changed between two property lists (new/changed upserted, removed deleted). */
export async function syncProperties(sb: SupabaseClient, userId: string, prev: Property[], next: Property[]) {
  for (const p of prev) if (!next.some((n) => n.id === p.id)) { fail("מחיקת נכס", (await sb.from("properties").delete().eq("id", p.id)).error); await removeFolder(sb, PLAN_BUCKET, `${userId}/${p.id}`).catch(() => undefined); }
  for (const n of next) {
    const old = prev.find((p) => p.id === n.id);
    if (!old || propSig(old) !== propSig(n)) await saveProperty(sb, userId, n);
    for (const o of old?.rooms ?? []) if (!n.rooms.some((r) => r.id === o.id)) fail("מחיקת חדר", (await sb.from("rooms").delete().eq("id", o.id)).error);
    for (const r of n.rooms) {
      const or = old?.rooms.find((x) => x.id === r.id);
      if (!or || roomSig(or) !== roomSig(r)) await saveRoom(sb, r);
    }
  }
}

// ───────────────────────── Projects (BOQ, quotes, change orders, payments, milestones) ─────────────────────────
import type { Assumptions, BoqItem, Project, Quote, RoomSnapshot } from "../schemas";

const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const newId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const r2 = (n: number) => Math.round(n * 100) / 100;
const DEFAULT_ASSUMPTIONS: Assumptions = { contingencyPct: 0.05, priceDriftPct: 0, allowanceFactor: 1, unclearFactor: 0.5 };

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function loadProjects(sb: SupabaseClient, properties: Property[]): Promise<Project[]> {
  const { data, error } = await sb.from("renovation_projects")
    .select("*, project_measurement_snapshots(*), bills_of_quantities(*, boq_items(*)), quotes(*, quote_items(*), contractors(business_name, verified)), change_orders(*), payments(*), milestones(*), invoices(*, invoice_items(*)), budget_forecasts(*), project_photos(*)").order("created_at");
  fail("טעינת פרויקטים", error);
  const photoPaths = (data ?? []).flatMap((p: any) => (p.project_photos ?? []).map((x: any) => x.storage_path as string));
  const urls = new Map<string, string>();
  if (photoPaths.length) {
    const { data: signed } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(photoPaths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return (data ?? []).map((p: any): Project => {
    const snaps = (p.project_measurement_snapshots ?? []).map((x: any) => x.snapshot as RoomSnapshot);
    const boqRow = p.bills_of_quantities?.[0];
    const boq: BoqItem[] = [...(boqRow?.boq_items ?? [])].sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((i: any): BoqItem => ({
      id: i.id, key: i.key, category: i.category, description: i.description, unit: i.unit, quantity: Number(i.quantity), wastePct: Number(i.waste_pct ?? 0),
      materialQuantity: i.material_min_agorot !== null ? r2(Number(i.quantity) * (1 + Number(i.waste_pct ?? 0))) : null,
      laborUnit: [Number(i.labor_min_agorot ?? 0), Number(i.labor_max_agorot ?? 0)], materialUnit: i.material_min_agorot !== null ? [Number(i.material_min_agorot), Number(i.material_max_agorot ?? i.material_min_agorot)] : null,
      quantitySource: i.quantity_source, confidence: i.confidence, verification: i.verification, notes: i.notes ?? "", roomIds: [],
    }));
    const quotes: Quote[] = (p.quotes ?? []).map((q: any): Quote => ({
      id: q.id, contractorName: q.contractors?.business_name ?? q.external_contractor_name ?? "קבלן", source: q.contractor_id ? "marketplace" : q.source_document_path ? "external" : "marketplace_demo", contractorId: q.contractor_id ?? undefined,
      verifiedContractor: !!q.contractors?.verified, vat: q.vat,
      warrantyMonths: q.warranty_months, paymentTerms: q.payment_terms ?? "", durationDays: q.duration_days, exclusions: q.exclusions ?? [], validUntil: q.valid_until, notes: q.notes ?? "", sourceDocument: q.source_document_path ?? undefined,
      items: (q.quote_items ?? []).map((it: any) => ({ id: it.id, boqKey: it.boq_key, description: it.description, totalAgorot: Number(it.total_agorot), materialsAgorot: it.materials_agorot ?? undefined, laborAgorot: it.labor_agorot ?? undefined, spec: it.spec ?? undefined, unclear: it.unclear ?? undefined, note: it.note ?? undefined })),
    }));
    return {
      id: p.id, name: p.name, propertyId: p.property_id, propertyName: properties.find((x) => x.id === p.property_id)?.name ?? "", roomIds: snaps.map((s: RoomSnapshot) => s.roomId), snapshot: snaps,
      scope: p.scope, notes: p.notes ?? "", finish: p.finish, budgetAgorot: Number(p.budget_agorot), startDate: p.start_date ?? "", endDate: p.end_date ?? "",
      photos: [...(p.project_photos ?? [])].sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((x: any) => ({ id: x.id, kind: x.kind, label: x.label ?? "", dataUrl: urls.get(x.storage_path) ?? "", storagePath: x.storage_path })), photoAnalysis: null, boq, boqConfirmed: !!boqRow?.confirmed, quotes, selectedQuoteId: p.budget_forecasts?.[0]?.quote_id ?? null,
      assumptions: p.budget_forecasts?.[0]?.assumptions ?? DEFAULT_ASSUMPTIONS,
      changeOrders: (p.change_orders ?? []).map((c: any) => ({ id: c.id, title: c.title, amountAgorot: Number(c.amount_agorot), status: c.status, createdAt: c.created_at })),
      payments: (p.payments ?? []).map((x: any) => ({ id: x.id, label: x.label ?? "", amountAgorot: Number(x.amount_agorot), date: x.paid_on })),
      milestones: (p.milestones ?? []).map((m: any) => ({ id: m.id, title: m.title, dueDate: m.due_date ?? "", done: m.done })),
      invoices: (p.invoices ?? []).map((inv: any): SavedInvoice => ({
        id: inv.id, createdAt: inv.created_at, confirmed: inv.confirmed, vatIncluded: inv.vat_included,
        lines: (inv.invoice_items ?? []).map((line: any) => ({ description: line.description, boqKey: line.boq_key, amountAgorot: Number(line.amount_agorot) })),
      })),
      status: p.status, createdAt: p.created_at, completedAt: p.completed_at ?? undefined,
    };
  });
}

async function saveProject(sb: SupabaseClient, userId: string, p: Project, previous?: Project) {
  const isNew = !previous;
  fail("שמירת פרויקט", (await sb.from("renovation_projects").upsert({ id: p.id, property_id: p.propertyId, owner_id: userId, name: p.name, scope: p.scope, finish: p.finish, budget_agorot: p.budgetAgorot, start_date: p.startDate || null, end_date: p.endDate || null, status: p.status, notes: p.notes, completed_at: p.status === "done" ? (p.completedAt ?? new Date().toISOString()) : null })).error);
  // Snapshots are immutable: written once, when the project is created.
  if (isNew && p.snapshot.length) fail("שמירת צילום מידות", (await sb.from("project_measurement_snapshots").insert(p.snapshot.map((s) => ({ project_id: p.id, room_id: s.roomId, snapshot: s })))).error);

  // Photos are only added at project creation. SVG demo images are not uploaded (bucket accepts png/jpeg/webp only).
  if (isNew) {
    const rows: { project_id: string; kind: string; storage_path: string; label: string; sort_order: number }[] = [];
    for (const [n, ph] of p.photos.entries()) {
      if (ph.storagePath || !ph.dataUrl.startsWith("data:")) continue;
      const blob = await (await fetch(ph.dataUrl)).blob();
      if (!PHOTO_MIMES.includes(blob.type)) continue;
      const path = `${userId}/${p.id}/${ph.id}.${blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg"}`;
      fail("העלאת תמונה", (await sb.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: blob.type, upsert: true })).error);
      rows.push({ project_id: p.id, kind: ph.kind, storage_path: path, label: ph.label, sort_order: n });
    }
    if (rows.length) fail("שמירת תמונות", (await sb.from("project_photos").insert(rows)).error);
  }

  fail("עדכון כתב כמויות", (await sb.from("bills_of_quantities").delete().eq("project_id", p.id)).error);
  const { data: boq, error: be } = await sb.from("bills_of_quantities").insert({ project_id: p.id, confirmed: p.boqConfirmed }).select("id").single();
  fail("שמירת כתב כמויות", be);
  if (boq && p.boq.length) fail("שמירת פריטי כתב כמויות", (await sb.from("boq_items").insert(p.boq.map((i, n) => ({
    boq_id: boq.id, key: i.key, category: i.category, description: i.description, unit: i.unit, quantity: i.quantity, waste_pct: i.wastePct,
    labor_min_agorot: i.laborUnit[0], labor_max_agorot: i.laborUnit[1], material_min_agorot: i.materialUnit?.[0] ?? null, material_max_agorot: i.materialUnit?.[1] ?? null,
    quantity_source: i.quantitySource, confidence: i.confidence, verification: i.verification, notes: i.notes, sort_order: n,
  })))).error);

  // Preserve contractor quotes and existing demo rows. This flow writes external quotes only.
  fail("עדכון הצעות", (await sb.from("quotes").delete().eq("project_id", p.id).is("contractor_id", null).not("source_document_path", "is", null)).error);
  const ids = new Map<string, string>();
  for (const q of p.quotes) {
    if (q.source === "marketplace") { ids.set(q.id, q.id); continue; }
    if (q.source === "marketplace_demo") {
      if (isUuid(q.id)) ids.set(q.id, q.id);
      continue;
    }
    const id = isUuid(q.id) ? q.id : newId(); ids.set(q.id, id);
    fail("שמירת הצעה", (await sb.from("quotes").insert({ id, project_id: p.id, external_contractor_name: q.contractorName, status: p.selectedQuoteId === q.id ? "selected" : "submitted", vat: q.vat, warranty_months: q.warrantyMonths, duration_days: q.durationDays, payment_terms: q.paymentTerms, exclusions: q.exclusions, valid_until: q.validUntil, notes: q.notes, source_document_path: q.source === "external" ? q.sourceDocument ?? "pasted-text" : null })).error);
    if (q.items.length) fail("שמירת פריטי הצעה", (await sb.from("quote_items").insert(q.items.map((it) => ({ quote_id: id, boq_key: it.boqKey, description: it.description, total_agorot: it.totalAgorot, materials_agorot: it.materialsAgorot ?? null, labor_agorot: it.laborAgorot ?? null, spec: it.spec ?? null, unclear: it.unclear ?? false, note: it.note ?? null })))).error);
  }
  fail("עדכון תחזית", (await sb.from("budget_forecasts").delete().eq("project_id", p.id)).error);
  fail("שמירת תחזית", (await sb.from("budget_forecasts").insert({ project_id: p.id, quote_id: p.selectedQuoteId ? ids.get(p.selectedQuoteId) ?? null : null, assumptions: p.assumptions })).error);

  fail("עדכון שינויים", (await sb.from("change_orders").delete().eq("project_id", p.id)).error);
  if (p.changeOrders.length) fail("שמירת שינויים", (await sb.from("change_orders").insert(p.changeOrders.map((c) => ({ project_id: p.id, title: c.title, amount_agorot: c.amountAgorot, status: c.status })))).error);
  fail("עדכון תשלומים", (await sb.from("payments").delete().eq("project_id", p.id)).error);
  if (p.payments.length) fail("שמירת תשלומים", (await sb.from("payments").insert(p.payments.map((x) => ({ project_id: p.id, label: x.label, amount_agorot: x.amountAgorot, paid_on: x.date })))).error);
}

async function syncMilestones(sb: SupabaseClient, project: Project, previous?: Project) {
  const changed = project.milestones.filter((m) => !previous?.milestones.some((old) => old.id === m.id && sig(old) === sig(m)));
  if (!changed.length) return;
  fail("שמירת אבני דרך", (await sb.from("milestones").upsert(changed.map((m) => ({
    id: m.id, project_id: project.id, title: m.title, due_date: m.dueDate || null, done: m.done,
  })))).error);
}

/** Photos are uploaded at creation. Analysis stays local, and invoice/milestone updates have separate write paths. */
const projSig = (p: Project) => sig({ ...p, photos: undefined, photoAnalysis: undefined, invoices: undefined, milestones: undefined });

export async function syncProjects(sb: SupabaseClient, userId: string, prev: Project[], next: Project[]) {
  for (const p of prev) if (!next.some((n) => n.id === p.id)) { fail("מחיקת פרויקט", (await sb.from("renovation_projects").delete().eq("id", p.id)).error); await removeFolder(sb, PHOTO_BUCKET, `${userId}/${p.id}`).catch(() => undefined); }
  for (const n of next) {
    const old = prev.find((p) => p.id === n.id);
    if (!old || projSig(old) !== projSig(n)) await saveProject(sb, userId, n, old);
    if (n.milestones !== old?.milestones) await syncMilestones(sb, n, old);
  }
}


export async function saveProjectInvoice(sb: SupabaseClient, projectId: string, invoice: SavedInvoice) {
  const { error } = await sb.rpc("save_project_invoice", {
    p_project_id: projectId,
    p_invoice_id: invoice.id,
    p_vat_included: invoice.vatIncluded,
    p_lines: invoice.lines.map((line) => ({
      description: line.description, boq_key: line.boqKey, amount_agorot: line.amountAgorot,
    })),
  });
  fail("שמירת חשבונית", error);
}
