import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { syncProperties } from "@/lib/repository/cloud";
import { createDemoProperty } from "@/lib/demo-data";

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
    r.eq = () => ({ error: null });
    r.select = () => ({ single: () => ({ error: null, data: { id: "boq-1" } }) });
    return r;
  };
  const sb = { from: (t: string) => ({ upsert: () => mk(t, "upsert"), insert: () => mk(t, "insert"), delete: () => mk(t, "delete") }) } as unknown as SupabaseClient;
  return { sb, calls };
}

describe("project sync", () => {
  const proj = createDemoProject(createDemoProperty());
  it("new project: writes project, immutable snapshot, BOQ, quotes, forecast", async () => {
    const { sb, calls } = fakeClient2();
    await syncProjects(sb, "u1", [], [proj]);
    expect(calls[0]).toBe("upsert:renovation_projects");
    expect(calls).toContain("insert:project_measurement_snapshots");
    expect(calls.filter((c) => c === "insert:quote_items")).toHaveLength(3);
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
