"use client";
import { RoomPhotos } from "@/components/room-photos";
import Link from "next/link";
import { use, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useStore } from "@/components/store";
import { RoomPanel } from "@/components/room-panel";
import { Button, Card, EmptyState, Field, Input, Notice, PageHeader, Select, Textarea } from "@/components/ui";
import { fromMeters, isAxisAlignedRect, toMeters, bounds, type Opening } from "@/lib/geometry";
import type { RoomPatch } from "@/lib/repository/types";
import { ROOM_TYPES, ROOM_TYPE_LABEL, type RoomType } from "@/lib/schemas";

export default function RoomPage({ params }: { params: Promise<{ id: string; roomId: string }> }) {
  const { id, roomId } = use(params);
  const { state, run } = useStore();
  const property = state.properties.find((p) => p.id === id);
  const room = property?.rooms.find((r) => r.id === roomId);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [form, setForm] = useState<{ name: string; type: RoomType; ceiling: string; notes: string; len: string; wid: string } | null>(null);
  if (!property || !room) return <EmptyState title="החדר לא נמצא" action={<Link className="text-brand underline" href={`/properties/${id}`}>חזרה לנכס</Link>} />;
  const rect = isAxisAlignedRect(toMeters(room.polygon, property.plan.widthM, property.plan.heightM));
  const f = form ?? { name: room.name, type: room.type, ceiling: String(room.ceilingHeightM), notes: room.infrastructureNotes, len: String(room.lengthM), wid: String(room.widthM) };
  const set = (p: Partial<typeof f>) => setForm({ ...f, ...p });
  const guard = (fn: () => void, ok: string) => { try { fn(); setMsg({ tone: "success", text: ok }); } catch (e) { setMsg({ tone: "danger", text: (e as Error).message }); } };

  const save = () => guard(() => {
    const ceiling = Number(f.ceiling), len = Number(f.len), wid = Number(f.wid);
    if (!f.name.trim()) throw new Error("יש להזין שם חדר");
    if (!(ceiling >= 1.8 && ceiling <= 6)) throw new Error("גובה תקרה חייב להיות בין 1.8 ל-6 מטר");
    const patch: RoomPatch = { name: f.name.trim(), type: f.type, ceilingHeightM: ceiling, infrastructureNotes: f.notes };
    if (rect && (len !== room.lengthM || wid !== room.widthM)) {
      if (!(len > 0 && wid > 0)) throw new Error("אורך ורוחב חייבים להיות חיוביים");
      const b = bounds(toMeters(room.polygon, property.plan.widthM, property.plan.heightM));
      if (b.minX + Math.max(len, wid) > property.plan.widthM + 1e-6 && b.minX + len > property.plan.widthM) throw new Error("החדר חורג מגבולות התכנית");
      patch.polygon = fromMeters([{ x: b.minX, y: b.minY }, { x: b.minX + len, y: b.minY }, { x: b.minX + len, y: b.minY + wid }, { x: b.minX, y: b.minY + wid }], property.plan.widthM, property.plan.heightM);
    }
    run((r) => r.updateRoom(id, roomId, patch));
    setForm(null);
  }, "נשמר. אם שונו מידות — יש לאמת אותן מחדש.");

  const addOpening = (kind: "door" | "window") => guard(() => run((r) => r.updateRoom(id, roomId, { openings: [...room.openings, { id: `o-${Date.now()}`, kind, widthM: kind === "door" ? 0.9 : 1, heightM: kind === "door" ? 2.1 : 1.2 }] })), "נוסף פתח");
  const patchOpening = (o: Opening, p: Partial<Opening>) => guard(() => run((r) => r.updateRoom(id, roomId, { openings: room.openings.map((x) => (x.id === o.id ? { ...x, ...p } : x)) })), "הפתח עודכן");

  return (
    <>
      <PageHeader title={`פרטי חדר: ${room.name}`} subtitle={property.name} actions={<Link href={`/properties/${id}`}><Button variant="secondary">חזרה לתכנית</Button></Link>} />
      {msg && <Notice tone={msg.tone} className="mb-4">{msg.text}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card>
            <h2 className="mb-4 font-bold">עריכת חדר</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="שם החדר" htmlFor="r-name"><Input id="r-name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field label="סוג חדר" htmlFor="r-type"><Select id="r-type" value={f.type} onChange={(e) => set({ type: e.target.value as RoomType })}>{ROOM_TYPES.map((t) => <option key={t} value={t}>{ROOM_TYPE_LABEL[t]}</option>)}</Select></Field>
              <Field label="גובה תקרה (מ׳)" htmlFor="r-ceil"><Input id="r-ceil" type="number" step="0.05" value={f.ceiling} onChange={(e) => set({ ceiling: e.target.value })} /></Field>
              <div />
              <Field label="אורך (מ׳)" hint={rect ? undefined : "חדר בצורה לא מלבנית — ערכו את הצורה בתכנית"} htmlFor="r-len"><Input id="r-len" type="number" step="0.05" disabled={!rect} value={f.len} onChange={(e) => set({ len: e.target.value })} /></Field>
              <Field label="רוחב (מ׳)" htmlFor="r-wid"><Input id="r-wid" type="number" step="0.05" disabled={!rect} value={f.wid} onChange={(e) => set({ wid: e.target.value })} /></Field>
              <div className="sm:col-span-2"><Field label="הערות תשתית" htmlFor="r-notes"><Textarea id="r-notes" value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field></div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={save}>שמירה</Button>
              <Button variant="soft" disabled={room.verification === "verified"} onClick={() => guard(() => run((r) => r.updateRoom(id, roomId, { verify: true })), "המידות סומנו כמאומתות")}>אישור המידות כמאומתות</Button>
            </div>
            <p className="mt-2 text-xs text-slate-500">מידות שחולצו או נערכו נחשבות מועמדות עד לאישורכם. פרויקטים קיימים שומרים עותק מידות קפוא ולא ישתנו.</p>
          </Card>
          <RoomPhotos propertyId={id} room={room} onDemoChange={(photos) => guard(() => run((r) => r.updateRoom(id, roomId, { photos })), "התמונות עודכנו")} />
          <Card>
            <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">פתחים (דלתות וחלונות)</h2>
              <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => addOpening("door")}><Plus className="h-4 w-4" /> דלת</Button><Button size="sm" variant="secondary" onClick={() => addOpening("window")}><Plus className="h-4 w-4" /> חלון</Button></div></div>
            {room.openings.length === 0 && <p className="text-sm text-slate-400">אין פתחים</p>}
            <div className="space-y-2">{room.openings.map((o) => (
              <div key={o.id} className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2"><span className="w-10 text-sm font-semibold">{o.kind === "door" ? "דלת" : "חלון"}</span>
                <Input type="number" step="0.05" aria-label="רוחב פתח" defaultValue={o.widthM} onBlur={(e) => Number(e.target.value) > 0 && Number(e.target.value) !== o.widthM && patchOpening(o, { widthM: Number(e.target.value) })} />
                <Input type="number" step="0.05" aria-label="גובה פתח" defaultValue={o.heightM} onBlur={(e) => Number(e.target.value) > 0 && Number(e.target.value) !== o.heightM && patchOpening(o, { heightM: Number(e.target.value) })} />
                <button aria-label="מחיקת פתח" className="text-danger" onClick={() => guard(() => run((r) => r.updateRoom(id, roomId, { openings: room.openings.filter((x) => x.id !== o.id) })), "הפתח נמחק")}><Trash2 className="h-4 w-4" /></button></div>))}</div>
          </Card>
        </div>
        <RoomPanel room={room} property={property} />
      </div>
    </>
  );
}
