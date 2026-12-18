import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { syncProperties } from "@/lib/repository/cloud";
import { createDemoProperty } from "@/lib/demo-data";
import { projectsWithoutDemoQuotes } from "@/lib/project-finance";

/** Records every table operation; every call succeeds. */
function fakeClient() {
  const calls: string[] = [];
  const chain = (table: string, op: string): Record<string, unknown> => {
    calls.push(`${op}:${table}`);
    const p: Record<string, unknown> = { error: null };
    p.eq = () => ({ error: null });
    return p;
  };
  const sb = { from: (t: string) => ({ upsert: () => chain(t, "upsert"), insert: () => chain(t, "insert"), delete: () => chain(t, "delete") }) } as unknown as SupabaseClient;
  return { sb, calls };
}

describe("cloud sync diff", () => {
  const base = [createDemoProperty()];
  it("writes nothing when nothing changed", async () => {
    const { sb, calls } = fakeClient();
    await syncProperties(sb, "u1", base, structuredClone(base));
    expect(calls).toEqual([]);
  });
  it("writes only the changed room", async () => {
    const { sb, calls } = fakeClient();
    const next = structuredClone(base);
    next[0].rooms[7].ceilingHeightM = 3;
    await syncProperties(sb, "u1", base, next);
    expect(calls.filter((c) => c.endsWith(":properties"))).toEqual([]);
    expect(calls.filter((c) => c === "upsert:rooms")).toHaveLength(1);
  });
  it("deletes removed properties and rooms; inserts new property", async () => {
    const a = fakeClient();
    await syncProperties(a.sb, "u1", base, []);
    expect(a.calls).toEqual(["delete:properties"]);
    const b = fakeClient();
    const next = structuredClone(base); next[0].rooms.pop();
    await syncProperties(b.sb, "u1", base, next);
    expect(b.calls).toEqual(["delete:rooms"]);
    const c = fakeClient();
    await syncProperties(c.sb, "u1", [], base);
    expect(c.calls).toContain("upsert:properties");
    expect(c.calls.filter((x) => x === "upsert:rooms")).toHaveLength(9);
  });
});

import { syncProjects } from "@/lib/repository/cloud";
import { createDemoProject } from "@/lib/demo-data";

function fakeClient2() {
  const calls: string[] = [];
  const mk = (t: string, op: string) => {
    calls.push(`${op}:${t}`);
    const r: Record<string, unknown> = { error: null, data: { id: "boq-1" } };
    r.eq = () => ({ error: null, is: () => ({ not: () => ({ error: null }) }) });
    r.select = () => ({ single: () => ({ error: null, data: { id: "boq-1" } }) });
    return r;
  };
  const sb = { from: (t: string) => ({ upsert: () => mk(t, "upsert"), insert: () => mk(t, "insert"), delete: () => mk(t, "delete") }) } as unknown as SupabaseClient;
  return { sb, calls };
}

describe("project sync", () => {
  const proj = createDemoProject(createDemoProperty());
  it("new project: writes project, immutable snapshot, BOQ and external quotes only", async () => {
    const { sb, calls } = fakeClient2();
    const external = { ...proj.quotes[0], source: "external" as const };
    await syncProjects(sb, "u1", [], [{ ...proj, quotes: [...proj.quotes, external] }]);
    expect(calls[0]).toBe("upsert:renovation_projects");
    expect(calls).toContain("insert:project_measurement_snapshots");
    expect(calls.filter((c) => c === "insert:quote_items")).toHaveLength(1);
    expect(calls).toContain("insert:budget_forecasts");
  });
  it("edited project never rewrites the snapshot; photos alone cause no write", async () => {
    const a = fakeClient2();
    await syncProjects(a.sb, "u1", [proj], [{ ...proj, boqConfirmed: true }]);
    expect(a.calls).not.toContain("insert:project_measurement_snapshots");
    expect(a.calls).toContain("upsert:renovation_projects");
    const b = fakeClient2();
    await syncProjects(b.sb, "u1", [proj], [{ ...proj, photos: [{ id: "x", kind: "current", label: "", dataUrl: "d" }] }]);
    expect(b.calls).toEqual([]);
  });
  it("removed project is deleted", async () => {
    const { sb, calls } = fakeClient2();
    await syncProjects(sb, "u1", [proj], []);
    expect(calls).toEqual(["delete:renovation_projects"]);
  });
});

describe("photo upload to private storage", () => {
  const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const SVG = "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E";
  function withStorage() {
    const uploads: { bucket: string; path: string; type: string }[] = [];
    const { sb, calls } = fakeClient2();
    const full = { ...(sb as unknown as Record<string, unknown>), storage: { from: (bucket: string) => ({ upload: async (path: string, blob: Blob) => { uploads.push({ bucket, path, type: blob.type }); return { error: null }; } }) } } as unknown as SupabaseClient;
    return { sb: full, calls, uploads };
  }
  it("uploads png under <user>/<project>/ in the private bucket; skips svg demo images", async () => {
    const { sb, calls, uploads } = withStorage();
    const p = { ...createDemoProject(createDemoProperty()), photos: [{ id: "ph-1", kind: "current" as const, label: "a", dataUrl: PNG }, { id: "ph-2", kind: "current" as const, label: "b", dataUrl: SVG }] };
    await syncProjects(sb, "user-1", [], [p]);
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatchObject({ bucket: "project-photos", type: "image/png" });
    expect(uploads[0].path.startsWith(`user-1/${p.id}/`)).toBe(true);
    expect(calls).toContain("insert:project_photos");
  });
});

it("updates a milestone without rewriting other project records", async () => {
  const { sb, calls } = fakeClient2();
  const project = createDemoProject(createDemoProperty());
  const [first, ...rest] = project.milestones;
  await syncProjects(sb, "u1", [project], [{ ...project, milestones: [{ ...first, title: "כותרת מעודכנת" }, ...rest] }]);
  expect(calls).toEqual(["upsert:milestones"]);
});

it("filters demo offers and their selection from the connected view without mutating storage", () => {
  const project = createDemoProject(createDemoProperty());
  const demo = project.quotes[0];
  const external = { ...demo, id: "external", source: "external" as const };
  const stored = { ...project, selectedQuoteId: demo.id, quotes: [demo, external] };
  const [visible] = projectsWithoutDemoQuotes([stored]);
  expect(visible.quotes).toEqual([external]);
  expect(visible.selectedQuoteId).toBeNull();
  expect(stored.quotes).toEqual([demo, external]);
  expect(stored.selectedQuoteId).toBe(demo.id);
});
