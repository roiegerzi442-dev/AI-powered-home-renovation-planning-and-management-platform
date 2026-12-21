import { describe, expect, it } from "vitest";
import { matchInvoiceToQuote, parseInvoiceDocument, vendorMismatchWarning } from "@/lib/extract/invoice-parser";

const DOC = `שיפוצי כהן בע"מ ח.פ 515123456
חשבונית מס מספר 10234
תאריך: 15/12/2026
ריצוף חדר רחצה 6,000
איטום 2,500
סה"כ לפני מע"מ 8,500
מע"מ 18% 1,530
סה"כ לתשלום 10,030`;

describe("invoice parser", () => {
  const p = parseInvoiceDocument(DOC);
  it("extracts header facts", () => {
    expect(p.invoiceNumber).toBe("10234");
    expect(p.invoiceDate).toBe("2026-12-15");
    expect(p.vendor).toContain("שיפוצי כהן");
    expect(p.subtotalAgorot).toBe(850_000);
    expect(p.vatAmountAgorot).toBe(153_000);
  });
  it("detects line items and that line amounts are before VAT", () => {
    expect(p.items.map((i) => i.totalAgorot)).toEqual([600_000, 250_000]);
    expect(p.vat).toBe("excluded");
    expect(p.warnings.join(" ")).not.toContain("אינו תואם");
  });
  it("warns on inconsistent totals and missing invoice number", () => {
    const bad = parseInvoiceDocument(DOC.replace("10,030", "12,000").replace("חשבונית מס מספר 10234", "מסמך"));
    expect(bad.warnings.join(" ")).toContain("אינו תואם");
    expect(bad.invoiceNumber).toBeNull();
    expect(bad.warnings.join(" ")).toContain("מספר חשבונית");
  });
  it("matches lines to contract items by key or description, never inventing a match", () => {
    const m = matchInvoiceToQuote(
      [{ description: "ריצוף חדר רחצה", boqKey: "floor_tiling", totalAgorot: 1 }, { description: "עבודה מיוחדת אחרת", boqKey: null, totalAgorot: 2 }, { description: "התקנת ארון אמבטיה גדול", boqKey: null, totalAgorot: 3 }],
      { items: [{ id: "1", boqKey: "floor_tiling", description: "ריצוף", totalAgorot: 1 }, { id: "2", boqKey: "vanity", description: "התקנת ארון אמבטיה", totalAgorot: 1 }] } as never);
    expect(m.map((x) => x.boqKey)).toEqual(["floor_tiling", null, "vanity"]);
  });
  it("flags a vendor that differs from the contractor", () => {
    expect(vendorMismatchWarning("שיפוצי כהן בע\"מ", "הדגמה – שיפוצי כהן")).toBeNull();
    expect(vendorMismatchWarning("אלומיניום לוי", "שיפוצי כהן")).toContain("שונה");
  });
});
