"use client";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "./store";
import { Button, Card, Notice } from "./ui";
import { getSupabase } from "@/lib/supabase/client";
import { compressImage, imageToDataUrl, PHOTO_TYPES, validateUpload } from "@/lib/files";
import type { Room } from "@/lib/schemas";

const BUCKET = "project-photos";
type Item = { key: string; url: string };

/** Room photos: cloud → private storage under <uid>/rooms/<roomId>/; demo → saved in this browser only. */
export function RoomPhotos({ propertyId, room, onDemoChange }: { propertyId?: string; room: Room; onDemoChange: (photos: string[]) => void }) {
  const { mode, userId } = useStore();
  const sb = getSupabase();
  const cloud = mode === "cloud" && !!sb && !!userId;
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const dir = `${userId}/rooms/${room.id}`;
  const load = useCallback(async () => {
    if (!cloud) return;
    try {
      const { data, error } = await sb!.storage.from(BUCKET).list(dir, { limit: 50 });
      if (error) throw error;
      const paths = (data ?? []).filter((f) => f.name).map((f) => `${dir}/${f.name}`);
      const { data: urls } = paths.length ? await sb!.storage.from(BUCKET).createSignedUrls(paths, 3600) : { data: [] };
      setItems((urls ?? []).filter((u) => u.path && u.signedUrl).map((u) => ({ key: u.path!, url: u.signedUrl! })));
    } catch (e) { setErr((e as Error).message); }
  }, [cloud, sb, dir]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  const shown: Item[] = cloud ? items : room.photos.map((u, i) => ({ key: String(i), url: u }));
  async function add(files: File[]) {
    setBusy(true); setErr(null);
    try {
      for (const f of files) {
        const v = validateUpload(f, PHOTO_TYPES, 12 * 1024 * 1024); if (!v.ok) throw new Error(v.error);
        if (cloud) { const path = `${dir}/${crypto.randomUUID()}.jpg`; const { error } = await sb!.storage.from(BUCKET).upload(path, await compressImage(f), { contentType: "image/jpeg" }); if (error) throw error; }
        else onDemoChange([...room.photos, await imageToDataUrl(f)]);
      }
      await load();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function remove(i: Item) {
    try { if (cloud) { const { error } = await sb!.storage.from(BUCKET).remove([i.key]); if (error) throw error; await load(); } else onDemoChange(room.photos.filter((_, n) => String(n) !== i.key)); }
    catch (e) { setErr((e as Error).message); }
  }
  return (
    <Card><h2 className="mb-2 font-bold">תמונות החדר</h2>
      {!cloud && <Notice tone="warning" className="mb-2">מצב הדגמה: התמונות נשמרות בדפדפן זה בלבד.</Notice>}
      {err && <Notice tone="danger" className="mb-2">{err}</Notice>}
      {shown.length === 0 && <p className="mb-2 text-sm text-slate-400">אין תמונות</p>}
      <div className="mb-3 grid gap-3 sm:grid-cols-3">{shown.map((i) => <figure key={i.key}><a href={i.url} target="_blank" rel="noopener noreferrer"><img src={i.url} alt={`תמונה של ${room.name}`} className="h-32 w-full rounded-xl object-cover" /></a><Button size="sm" variant="ghost" onClick={() => remove(i)}>מחיקה</Button></figure>)}</div>
      <label className="inline-flex h-10 cursor-pointer items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50">{busy ? "מעלה…" : "הוספת תמונה"}
        <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void add(f); }} /></label>
      <p className="mt-2 text-xs text-slate-500">התמונות פרטיות ונראות רק לכם. הן אינן נשלחות לקבלנים אלא אם תאשרו תמונה בבקשת הצעות.</p>
    </Card>
  );
}
