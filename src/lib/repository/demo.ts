import { statusAfterSelection } from "../lifecycle";
import { priceGeneratedBoq } from "../catalog";
import { generateBoq } from "../boq";
import { createDemoProject, createDemoProperty, snapshotRoom } from "../demo-data";
import { metricsFromPolygon, round, validatePolygon } from "../geometry";
import { propertyFormSchema, type Assumptions, type ChangeOrder, type Project, type Property, type PropertyForm, type Quote, type Room } from "../schemas";
import type { AppState, DataRepository, NewProjectInput, RoomPatch, WizardDraft } from "./types";

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export class MemoryStorage implements StorageLike {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

/** Demo data lives under its own key and never mixes with real (Supabase) accounts. */
export const DEMO_STORAGE_KEY = "renovai:demo:v1";
let seq = 0;
/** UUIDs so ids are valid Postgres uuid keys when synced to Supabase. */
const uid = (p: string) => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`);

export const emptyState = (): AppState => ({ properties: [], projects: [], wizard: null, version: 1 });

export const initialDemoState = (): AppState => {
  const property = createDemoProperty();
  return { properties: [property], projects: [createDemoProject(property)], wizard: null, version: 1 };
};

export class DemoRepository implements DataRepository {
  private state: AppState;
  constructor(private storage: StorageLike, private key = DEMO_STORAGE_KEY, private initial: () => AppState = initialDemoState) {
    this.state = this.load();
  }
  /** Cloud mode: replace the property list with what was loaded from the database. */
  replaceProperties(properties: Property[]) { this.commit({ ...this.state, properties }); }
  replaceProjects(projects: Project[]) { this.commit({ ...this.state, projects }); }
  private load(): AppState {
    try {
      const raw = this.storage.getItem(this.key);
      if (raw) { const s = JSON.parse(raw) as AppState; if (s.version === 1) return s; }
    } catch { /* corrupt storage → reseed */ }
    return this.initial();
  }
  private commit(next: AppState) {
    this.state = next;
    try { this.storage.setItem(this.key, JSON.stringify(next)); } catch { /* quota: keep in-memory */ }
  }
  getState() { return this.state; }

  private prop(id: string): Property {
    const p = this.state.properties.find((x) => x.id === id);
    if (!p) throw new Error("הנכס לא נמצא");
    return p;
  }
  private proj(id: string): Project {
    const p = this.state.projects.find((x) => x.id === id);
    if (!p) throw new Error("הפרויקט לא נמצא");
    return p;
  }
  private setProp(p: Property) { this.commit({ ...this.state, properties: this.state.properties.map((x) => (x.id === p.id ? p : x)) }); return p; }
  private setProj(p: Project) { this.commit({ ...this.state, projects: this.state.projects.map((x) => (x.id === p.id ? p : x)) }); return p; }

  createProperty(form: PropertyForm): Property {
    const f = propertyFormSchema.parse(form);
    const p: Property = { ...f, id: uid("prop"), plan: { widthM: 12.5, heightM: 10, source: "none", calibrated: false }, rooms: [], history: [], documents: [] };
    this.commit({ ...this.state, properties: [...this.state.properties, p] });
    return p;
  }
  updateProperty(id: string, patch: Partial<PropertyForm>): Property {
    const cur = this.prop(id);
    const f = propertyFormSchema.parse({ ...cur, ...patch });
    return this.setProp({ ...cur, ...f });
  }
  deleteProperty(id: string) {
    this.prop(id);
    this.commit({ ...this.state, properties: this.state.properties.filter((p) => p.id !== id), projects: this.state.projects.filter((p) => p.propertyId !== id) });
  }

  setPlan(propertyId: string, plan: Property["plan"]): Property {
    const prop = this.prop(propertyId);
    if (!(plan.widthM > 0 && plan.heightM > 0)) throw new Error("מידות התכנית חייבות להיות חיוביות");
    const changed = plan.widthM !== prop.plan.widthM || plan.heightM !== prop.plan.heightM;
    const rooms = changed ? prop.rooms.map((r) => { const m = metricsFromPolygon(r.polygon, plan, r.ceilingHeightM, r.openings); return { ...r, ...m, verification: "unverified" as const }; }) : prop.rooms;
    return this.setProp({ ...prop, plan, rooms });
  }
  updateRoom(propertyId: string, roomId: string, patch: RoomPatch): Room {
    const prop = this.prop(propertyId);
    const cur = prop.rooms.find((r) => r.id === roomId);
    if (!cur) throw new Error("החדר לא נמצא");
    const { verify, ...rest } = patch;
    let next: Room = { ...cur, ...rest };
    if (patch.polygon) {
      const chk = validatePolygon(patch.polygon);
      if (!chk.ok) throw new Error(chk.reason);
    }
    if (patch.polygon || patch.openings || patch.ceilingHeightM) {
      const m = metricsFromPolygon(next.polygon, prop.plan, next.ceilingHeightM, next.openings);
      // Geometry edits recompute metrics; explicit manual values (patch) win for irregular rooms.
      next = { ...next, areaSqm: patch.areaSqm ?? m.areaSqm, perimeterM: patch.perimeterM ?? m.perimeterM, lengthM: patch.lengthM ?? m.lengthM, widthM: patch.widthM ?? m.widthM };
    }
    if (next.areaSqm <= 0 || next.ceilingHeightM < 1.8) throw new Error("ערכים לא תקינים");
    next.verification = verify ? "verified" : patch.polygon || patch.areaSqm || patch.lengthM || patch.widthM ? "unverified" : cur.verification;
    if (verify === false) next.verification = "unverified";
    // NOTE: existing project snapshots are intentionally NOT touched.
    this.setProp({ ...prop, rooms: prop.rooms.map((r) => (r.id === roomId ? next : r)) });
    return next;
  }
  addRoom(propertyId: string, r: Pick<Room, "name" | "type" | "polygon" | "ceilingHeightM"> & { verification?: Room["verification"] }): Room {
    const prop = this.prop(propertyId);
    const chk = validatePolygon(r.polygon);
    if (!chk.ok) throw new Error(chk.reason);
    const m = metricsFromPolygon(r.polygon, prop.plan, r.ceilingHeightM, []);
    const room: Room = { id: uid("room"), propertyId, ...r, lengthM: m.lengthM, widthM: m.widthM, areaSqm: m.areaSqm, perimeterM: m.perimeterM, openings: [], infrastructureNotes: "", photos: [], history: [], verification: r.verification ?? "unverified" };
    this.setProp({ ...prop, rooms: [...prop.rooms, room] });
    return room;
  }
  deleteRoom(propertyId: string, roomId: string) {
    const prop = this.prop(propertyId);
    this.setProp({ ...prop, rooms: prop.rooms.filter((r) => r.id !== roomId) });
  }

  /** Retrieves VERIFIED/stored room measurements automatically and freezes them as a snapshot. */
  createProject(input: NewProjectInput): Project {
    const prop = this.prop(input.propertyId);
    const rooms = prop.rooms.filter((r) => input.roomIds.includes(r.id));
    if (!rooms.length) throw new Error("יש לבחור לפחות חדר אחד");
    if (!input.scope.length) throw new Error("יש לבחור לפחות סוג עבודה אחד");
    const at = new Date().toISOString();
    const snapshot = rooms.map((r) => snapshotRoom(r, at));
    const generated = generateBoq(snapshot, input.scope, input.finish, uid("b"));
    const p: Project = {
      id: uid("proj"), name: input.name || `שיפוץ ${rooms.map((r) => r.name).join(", ")}`, propertyId: prop.id, propertyName: prop.name, roomIds: rooms.map((r) => r.id), snapshot,
      scope: input.scope, notes: input.notes, finish: input.finish, budgetAgorot: input.budgetAgorot, startDate: input.startDate, endDate: input.endDate,
      photos: input.photos, photoAnalysis: input.analysis ?? null, boq: input.catalog ? priceGeneratedBoq(generated, input.catalog) : generated, boqConfirmed: false, quotes: [], selectedQuoteId: null,
      assumptions: { contingencyPct: 0.05, priceDriftPct: 0, allowanceFactor: 1, unclearFactor: 0.5 }, changeOrders: [], payments: [], milestones: [], status: "planning", createdAt: at,
    };
    this.commit({ ...this.state, projects: [...this.state.projects, p], wizard: null });
    return p;
  }
  updateProject(id: string, patch: Partial<Project>): Project { return this.setProj({ ...this.proj(id), ...patch, id }); }
  addQuote(projectId: string, quote: Quote): Project {
    const p = this.proj(projectId);
    if (!p.boq.length) throw new Error("יש ליצור כתב כמויות לפני הוספת הצעות");
    return this.setProj({ ...p, quotes: [...p.quotes.filter((q) => q.id !== quote.id), quote], status: p.status === "planning" ? "quotes" : p.status });
  }
  selectQuote(projectId: string, quoteId: string | null): Project {
    const p = this.proj(projectId);
    if (quoteId && !p.quotes.some((q) => q.id === quoteId)) throw new Error("ההצעה לא נמצאה");
    return this.setProj({ ...p, selectedQuoteId: quoteId, status: statusAfterSelection(p.status, quoteId) });
  }
  setAssumptions(projectId: string, a: Assumptions): Project { return this.setProj({ ...this.proj(projectId), assumptions: a }); }
  addChangeOrder(projectId: string, title: string, amountAgorot: number): Project {
    if (!title.trim() || !Number.isInteger(amountAgorot)) throw new Error("נתוני שינוי לא תקינים");
    const p = this.proj(projectId);
    const co: ChangeOrder = { id: uid("co"), title: title.trim(), amountAgorot, status: "pending", createdAt: new Date().toISOString() };
    return this.setProj({ ...p, changeOrders: [...p.changeOrders, co] });
  }
  setChangeOrderStatus(projectId: string, id: string, status: ChangeOrder["status"]): Project {
    const p = this.proj(projectId);
    return this.setProj({ ...p, changeOrders: p.changeOrders.map((c) => (c.id === id ? { ...c, status } : c)) });
  }
  saveWizard(d: WizardDraft | null) { this.commit({ ...this.state, wizard: d }); }
  reset() { this.storage.removeItem(this.key); this.state = this.initial(); this.commit(this.state); }
}
export { round };
