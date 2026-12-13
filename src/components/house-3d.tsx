"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Room } from "@/lib/schemas";
import { centroid, toMeters } from "@/lib/geometry";
import { sunDirection, wallSegments } from "@/lib/house3d";
import { Button } from "./ui";

const FILL: Record<string, number> = { living: 0xede7fd, kitchen: 0xfff0db, bedroom: 0xe4eefb, office: 0xe3f5ea, bathroom: 0xd9f0f4, toilet: 0xddeff2, hallway: 0xf0f1f6, balcony: 0xeaf4dd, other: 0xe9ebf3 };
const SELECTED = 0xb7a2f8;
const WALL_THICKNESS = 0.15;

const MAX_LAMPS = 10;

type Props = { rooms: Room[]; plan: { widthM: number; heightM: number }; selectedIds: string[]; onSelect: (ids: string[]) => void };

/** Interactive 3D illustration of the stored room geometry (orbit/zoom, click a room, roof toggle, sun slider). */
export function House3D({ rooms, plan, selectedIds, onSelect }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<{ setSun: (h: number) => void; setRoof: (v: boolean) => void; topDown: () => void; focus: (id: string | null) => void; enter: (id: string) => void; exit: () => void } | null>(null);
  const onSelectRef = useRef(onSelect);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  const [hour, setHour] = useState(13);
  const [roof, setRoof] = useState(false);
  const [inside, setInside] = useState(false);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf3f5fb);
    const w = () => el.clientWidth || 600, h = () => el.clientHeight || 420;
    const camera = new THREE.PerspectiveCamera(45, w() / h(), 0.1, 500);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(w(), h());
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);

    const cx = plan.widthM / 2, cz = plan.heightM / 2, span = Math.max(plan.widthM, plan.heightM);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(cx, 0, cz);
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.enableDamping = true;
    const iso = () => { camera.position.set(cx + span * 0.35, span * 1.15, cz + span * 0.75); controls.target.set(cx, 0, cz); };
    iso();

    const hemi = new THREE.HemisphereLight(0xffffff, 0xb8bfd6, 0.7);
    const sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.far = span * 4;
    scene.add(hemi, sun, sun.target);
    sun.target.position.set(cx, 0, cz);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(span * 3, span * 3), new THREE.MeshStandardMaterial({ color: 0xe6e9f2 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -0.02, cz); ground.receiveShadow = true;
    scene.add(ground);

    // Floors (clickable)
    const floors = new Map<string, THREE.Mesh>();
    const pickables: THREE.Object3D[] = [];
    for (const r of rooms) {
      const m = toMeters(r.polygon, plan.widthM, plan.heightM);
      const shape = new THREE.Shape(m.map((p) => new THREE.Vector2(p.x, p.y)));
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: FILL[r.type] ?? FILL.other, side: THREE.DoubleSide }));
      mesh.rotation.x = Math.PI / 2; // shape (x, y) -> world (x, z)
      mesh.position.y = 0.01;
      mesh.receiveShadow = true;
      mesh.userData.roomId = r.id;
      scene.add(mesh); floors.set(r.id, mesh); pickables.push(mesh);
    }

    // Walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    for (const s of wallSegments(rooms, plan)) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(s.length, s.heightM, WALL_THICKNESS), wallMat);
      box.position.set((s.x1 + s.x2) / 2, s.heightM / 2, (s.z1 + s.z2) / 2);
      box.rotation.y = -Math.atan2(s.z2 - s.z1, s.x2 - s.x1);
      box.castShadow = true; box.receiveShadow = true;
      scene.add(box);
    }

    // Roof slab (toggle): lifts away to look "above the home"
    const roofMeshes: THREE.Mesh[] = [];
    for (const r of rooms) {
      const m = toMeters(r.polygon, plan.widthM, plan.heightM);
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(m.map((p) => new THREE.Vector2(p.x, p.y)))), new THREE.MeshStandardMaterial({ color: 0xd4d9e8, side: THREE.DoubleSide }));
      mesh.rotation.x = Math.PI / 2; mesh.position.y = r.ceilingHeightM; mesh.visible = false; mesh.castShadow = true;
      scene.add(mesh); roofMeshes.push(mesh);
    }

    // Room labels (sprites) and ceiling lamps that light up when the sun is low
    const lamps: THREE.PointLight[] = [];
    const bulbs: THREE.Mesh[] = [];
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffd98a, emissiveIntensity: 0 });
    const biggest = [...rooms].sort((a, b) => b.areaSqm - a.areaSqm);
    for (const r of rooms) {
      const c = centroid(toMeters(r.polygon, plan.widthM, plan.heightM));
      const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
      const g = cv.getContext("2d")!;
      g.fillStyle = "rgba(255,255,255,0.85)"; g.fillRect(0, 0, 256, 64);
      g.fillStyle = "#1d2440"; g.font = "bold 26px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(r.name.length > 18 ? `${r.name.slice(0, 17)}…` : r.name, 128, 32);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
      spr.scale.set(2.4, 0.6, 1); spr.position.set(c.x, 0.6, c.y); spr.renderOrder = 10;
      spr.userData.label = true;
      scene.add(spr);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), lampMat);
      bulb.position.set(c.x, r.ceilingHeightM - 0.15, c.y);
      scene.add(bulb); bulbs.push(bulb);
      if (biggest.indexOf(r) < MAX_LAMPS) {
        const pl = new THREE.PointLight(0xffd98a, 0, Math.max(4, Math.sqrt(r.areaSqm) * 2.2), 1.6);
        pl.position.copy(bulb.position); scene.add(pl); lamps.push(pl);
      }
    }
    const centers = new Map(rooms.map((r) => [r.id, centroid(toMeters(r.polygon, plan.widthM, plan.heightM))]));

    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return; // was a drag, not a click
      const rect = renderer.domElement.getBoundingClientRect();
      ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObjects(pickables)[0];
      onSelectRef.current(hit ? [hit.object.userData.roomId as string] : []);
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    let raf = 0;
    const loop = () => { controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(loop); };
    loop();
    const onResize = () => { camera.aspect = w() / h(); camera.updateProjectionMatrix(); renderer.setSize(w(), h()); };
    const ro = new ResizeObserver(onResize); ro.observe(el);

    api.current = {
      setSun: (hr) => {
        const d = sunDirection(hr);
        sun.position.set(cx + d.x * span * 1.5, d.y * span * 1.5, cz + d.z * span);
        sun.intensity = d.intensity * 1.1;
        hemi.intensity = 0.55 + d.intensity * 0.6;
        scene.background = new THREE.Color().setHSL(0.62, 0.35, 0.12 + d.intensity * 0.8);
        const dark = Math.min(1, Math.max(0, (0.5 - d.intensity) / 0.35)); // lights come on as the sun gets low
        lampMat.emissiveIntensity = dark * 1.5;
        lamps.forEach((l) => { l.intensity = dark * 14; });
      },
      setRoof: (v) => roofMeshes.forEach((m) => { m.visible = v; }),
      topDown: () => { camera.position.set(cx, span * 1.6, cz + 0.01); controls.target.set(cx, 0, cz); },
      enter: (id) => {
        const c = centers.get(id); if (!c) return;
        roofMeshes.forEach((m) => { m.visible = true; }); // the roof acts as a ceiling from inside
        scene.children.forEach((o) => { if (o.userData.label) o.visible = false; });
        controls.minDistance = 0.01; controls.maxPolarAngle = Math.PI;
        // Face the farthest corner so the first view shows the room, not a wall right in front of the lens.
        const poly = toMeters(rooms.find((r) => r.id === id)!.polygon, plan.widthM, plan.heightM);
        const far = poly.reduce((a, q) => (Math.hypot(q.x - c.x, q.y - c.y) > Math.hypot(a.x - c.x, a.y - c.y) ? q : a), poly[0]);
        const len = Math.hypot(far.x - c.x, far.y - c.y) || 1, dx = (far.x - c.x) / len, dz = (far.y - c.y) / len;
        camera.fov = 75; camera.updateProjectionMatrix();
        controls.target.set(c.x, 1.5, c.y); camera.position.set(c.x - dx * 0.05, 1.5, c.y - dz * 0.05);
      },
      exit: () => {
        roofMeshes.forEach((m) => { m.visible = false; });
        scene.children.forEach((o) => { if (o.userData.label) o.visible = true; });
        camera.fov = 45; camera.updateProjectionMatrix();
        controls.minDistance = 0; controls.maxPolarAngle = Math.PI / 2 - 0.02; iso();
      },
      focus: (id) => floors.forEach((m, rid) => (m.material as THREE.MeshStandardMaterial).color.setHex(rid === id ? SELECTED : FILL[rooms.find((r) => r.id === rid)?.type ?? "other"] ?? FILL.other)),
    };
    api.current.setSun(13);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      controls.dispose(); renderer.dispose();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | undefined; mat?.dispose?.(); });
      el.removeChild(renderer.domElement);
      api.current = null;
    };
  }, [rooms, plan]);

  useEffect(() => { api.current?.setSun(hour); }, [hour]);
  useEffect(() => { if (!inside) api.current?.setRoof(roof); }, [roof, inside]);
  useEffect(() => { api.current?.focus(selectedIds[0] ?? null); }, [selectedIds, rooms, plan]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <Button size="sm" variant="secondary" onClick={() => setRoof((v) => !v)}>{roof ? "הסרת גג" : "הוספת גג"}</Button>
        <Button size="sm" variant="secondary" onClick={() => { setInside(false); setRoof(false); api.current?.exit(); api.current?.topDown(); }}>מבט מלמעלה</Button>
        {inside
          ? <Button size="sm" onClick={() => { setInside(false); setRoof(false); api.current?.exit(); }}>יציאה מהחדר</Button>
          : <Button size="sm" disabled={!selectedIds[0]} onClick={() => { setInside(true); setRoof(false); api.current!.enter(selectedIds[0]); }} title="בחרו חדר בלחיצה על הרצפה">כניסה לחדר שנבחר</Button>}
        <label className="flex items-center gap-2">שעה ביום
          <input type="range" min={6} max={20} step={0.5} value={hour} onChange={(e) => setHour(Number(e.target.value))} aria-label="שעה ביום" />
          <span className="w-12 tabular-nums">{String(Math.floor(hour)).padStart(2, "0")}:{hour % 1 ? "30" : "00"}</span>
        </label>
      </div>
      <div ref={mount} className="h-[440px] w-full overflow-hidden rounded-xl border border-slate-200" role="img" aria-label="תצוגת תלת־ממד של הדירה" />
      <p className="mt-2 text-xs text-slate-500">הדגמה: המודל מופק אוטומטית מהחדרים השמורים (מועמדים עד לאימות) ואינו מדידה. גרירה לסיבוב, גלגלת לזום, לחיצה על רצפה לבחירת חדר ואז &quot;כניסה לחדר&quot; (גרירה להסתכלות סביב). בשעות הערב נדלקים אורות. השמש והאור הם הדמיה בלבד.</p>
    </div>
  );
}
