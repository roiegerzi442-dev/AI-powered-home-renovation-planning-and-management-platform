"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Room } from "@/lib/schemas";
import { toMeters } from "@/lib/geometry";
import { sunDirection, wallSegments } from "@/lib/house3d";
import { Button } from "./ui";

const FILL: Record<string, number> = { living: 0xede7fd, kitchen: 0xfff0db, bedroom: 0xe4eefb, office: 0xe3f5ea, bathroom: 0xd9f0f4, toilet: 0xddeff2, hallway: 0xf0f1f6, balcony: 0xeaf4dd, other: 0xe9ebf3 };
const SELECTED = 0xb7a2f8;
const WALL_THICKNESS = 0.15;

type Props = { rooms: Room[]; plan: { widthM: number; heightM: number }; selectedIds: string[]; onSelect: (ids: string[]) => void };

/** Interactive 3D illustration of the stored room geometry (orbit/zoom, click a room, roof toggle, sun slider). */
export function House3D({ rooms, plan, selectedIds, onSelect }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<{ setSun: (h: number) => void; setRoof: (v: boolean) => void; topDown: () => void; focus: (id: string | null) => void } | null>(null);
  const onSelectRef = useRef(onSelect);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  const [hour, setHour] = useState(13);
  const [roof, setRoof] = useState(false);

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
      },
      setRoof: (v) => roofMeshes.forEach((m) => { m.visible = v; }),
      topDown: () => { camera.position.set(cx, span * 1.6, cz + 0.01); controls.target.set(cx, 0, cz); },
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
  useEffect(() => { api.current?.setRoof(roof); }, [roof]);
  useEffect(() => { api.current?.focus(selectedIds[0] ?? null); }, [selectedIds, rooms, plan]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <Button size="sm" variant="secondary" onClick={() => setRoof((v) => !v)}>{roof ? "הסרת גג" : "הוספת גג"}</Button>
        <Button size="sm" variant="secondary" onClick={() => api.current?.topDown()}>מבט מלמעלה</Button>
        <label className="flex items-center gap-2">שעה ביום
          <input type="range" min={6} max={20} step={0.5} value={hour} onChange={(e) => setHour(Number(e.target.value))} aria-label="שעה ביום" />
          <span className="w-12 tabular-nums">{String(Math.floor(hour)).padStart(2, "0")}:{hour % 1 ? "30" : "00"}</span>
        </label>
      </div>
      <div ref={mount} className="h-[440px] w-full overflow-hidden rounded-xl border border-slate-200" role="img" aria-label="תצוגת תלת־ממד של הדירה" />
      <p className="mt-2 text-xs text-slate-500">הדגמה: המודל מופק אוטומטית מהחדרים השמורים (מועמדים עד לאימות) ואינו מדידה. גרירה לסיבוב, גלגלת לזום, לחיצה על רצפה לבחירת חדר. השמש והאור הם הדמיה בלבד.</p>
    </div>
  );
}
