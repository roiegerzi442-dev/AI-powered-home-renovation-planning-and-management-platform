import { describe, expect, it } from "vitest";
import { ratingSummary, renovationHistory, statusAfterSelection } from "@/lib/lifecycle";
import { describeNotification, renderNotificationEmail } from "@/lib/notification-text";
import { createDemoProject, createDemoProperty } from "@/lib/demo-data";

describe("project lifecycle", () => {
  it("selecting a quote activates the project; clearing returns to quotes; finished projects never move back", () => {
    expect(statusAfterSelection("quotes", "q1")).toBe("active");
    expect(statusAfterSelection("active", null)).toBe("quotes");
    expect(statusAfterSelection("done", "q1")).toBe("done");
    expect(statusAfterSelection("planning", null)).toBe("planning");
  });
  it("renovation history lists completed projects of that property only, newest first, with the contractor and payments", () => {
    const prop = createDemoProperty(), proj = createDemoProject(prop);
    const q = proj.quotes[0];
    const done = { ...proj, id: "p-done", name: "שיפוץ אמבטיה", status: "done" as const, completedAt: "2026-12-20T10:00:00Z", selectedQuoteId: q.id, payments: [{ id: "x", label: "מקדמה", amountAgorot: 500_000, date: "2026-12-01" }] };
    const other = { ...proj, id: "p-open", status: "active" as const };
    const elsewhere = { ...done, id: "p-else", propertyId: "other-property" };
    const h = renovationHistory(prop, [other, done, elsewhere]);
    expect(h[0]).toMatchObject({ date: "2026-12-20", title: "שיפוץ אמבטיה" });
    expect(h[0].description).toContain(q.contractorName);
    expect(h[0].description).toContain("5,000");
    expect(h.filter((x) => x.title === "שיפוץ אמבטיה")).toHaveLength(1);
    expect(h.length).toBe(prop.history.length + 1);
  });
  it("rating summary ignores invalid ratings", () => {
    expect(ratingSummary([{ rating: 5 }, { rating: 4 }, { rating: 9 }])).toEqual({ count: 2, average: 4.5 });
    expect(ratingSummary([])).toEqual({ count: 0, average: null });
  });
});

describe("notification wording and emails", () => {
  it("links every kind to the right place", () => {
    expect(describeNotification({ kind: "quote_accepted", payload: {} }).path).toBe("/contractor/projects");
    expect(describeNotification({ kind: "message", payload: { project_id: "p", contractor_id: "c" } }).path).toBe("/messages?project=p&contractor=c");
    expect(describeNotification({ kind: "zzz", payload: null }).path).toBe("/dashboard");
  });
  it("emails carry no user-written content, escape HTML and include an opt-out link", () => {
    const e = renderNotificationEmail({ kind: "message", payload: { project_id: "p<script>", contractor_id: "c" } }, "https://app.example/");
    expect(e.subject).toContain("הודעה חדשה");
    expect(e.html).not.toContain("<script>");
    expect(e.text).toContain("https://app.example/messages?project=p%3Cscript%3E");
    expect(e.text).toContain("https://app.example/settings");
    expect(e.html).toContain("dir=\"rtl\"");
  });
});
