import { describe, expect, it } from "vitest";
import { confirmAll, generateBoq, boqTotals, itemRange, needsConfirmation } from "@/lib/boq";
import { createDemoProperty, createDemoProject, createDemoQuotes, DEMO_SCOPE, snapshotRoom } from "@/lib/demo-data";
import { analyzeQuote, compareQuotes, normalizeQuote, quoteSubtotal, itemSplitReconciles, questionsForContractor } from "@/lib/quotes";
import { computeForecast, computeScenarios, DEFAULT_ASSUMPTIONS } from "@/lib/forecast";
import { reconcileInvoice } from "@/lib/invoice";
import { calculateRenovation } from "@/lib/calculator";
import { ils } from "@/lib/money";
import { parseQuoteText } from "@/lib/ai/provider";
import type { ChangeOrder } from "@/lib/schemas";

const prop = createDemoProperty();
const project = createDemoProject(prop);
const [A, B, C] = createDemoQuotes();
const boq = project.boq;

describe("BOQ", () => {
  it("bathroom BOQ quantities derive from verified measurements", () => {
    const q = (k: string) => boq.find((i) => i.key === k)!;
    expect(q("floor_tiling").quantity).toBe(6);
    expect(q("floor_tiling").materialQuantity).toBeCloseTo(6.6); // waste on material only
    expect(q("wall_tiling").quantity).toBeCloseTo(24.96);
    expect(q("demolition").quantity).toBeCloseTo(30.96);
  });
  it("waste allowance is not applied to labor", () => {
    const f = boq.find((i) => i.key === "floor_tiling")!;
    const r = itemRange(f);
    expect(r.min).toBe(Math.round(6 * f.laborUnit[0] + 6.6 * f.materialUnit![0]));
  });
  it("plumbing/electrical are low-confidence lump sums needing confirmation", () => {
    for (const k of ["plumbing", "electrical"]) { const i = boq.find((x) => x.key === k)!; expect(i.confidence).toBe("low"); expect(i.quantitySource).toBe("lump_estimate"); expect(i.verification).toBe("needs_confirmation"); }
    expect(needsConfirmation(confirmAll(boq))).toHaveLength(0);
  });
  it("unverified rooms lower confidence", () => {
    const r = { ...prop.rooms.find((x) => x.id === "room-bath")!, verification: "unverified" as const };
    const items = generateBoq([snapshotRoom(r)], [...DEMO_SCOPE], "standard");
    expect(items.find((i) => i.key === "floor_tiling")!.confidence).toBe("low");
  });
  it("totals scale with finish level", () => {
    const eco = boqTotals(generateBoq(project.snapshot, [...DEMO_SCOPE], "economy")).mid;
    const prem = boqTotals(generateBoq(project.snapshot, [...DEMO_SCOPE], "premium")).mid;
    expect(eco).toBeLessThan(boqTotals(boq).mid); expect(boqTotals(boq).mid).toBeLessThan(prem);
  });
});

describe("demo quotes", () => {
  it("line items reconcile with displayed totals exactly", () => {
    expect(quoteSubtotal(A)).toBe(ils(28500)); expect(quoteSubtotal(B)).toBe(ils(32000)); expect(quoteSubtotal(C)).toBe(ils(36500));
    for (const q of [A, B, C]) expect(itemSplitReconciles(q)).toBe(true);
  });
  it("normalises VAT: A excludes VAT", () => {
    expect(normalizeQuote(A).inclVat).toBe(ils(33630));
    expect(normalizeQuote(B).inclVat).toBe(ils(32000));
  });
  it("missing work is never zero cost: A is missing waste removal + waterproofing", () => {
    const a = analyzeQuote(A, boq);
    expect(a.missingKeys.sort()).toEqual(["waste_removal", "waterproofing"]);
    expect(a.allowanceInclVat).toBeGreaterThan(0);
    expect(analyzeQuote(C, boq).missingKeys).toHaveLength(0);
    expect(analyzeQuote(B, boq).unclearKeys).toEqual(["waterproofing"]);
  });
  it("cheapest displayed quote is not the lowest adjusted cost", () => {
    const c = compareQuotes([A, B, C], boq);
    expect(c.cheapestDisplayed).toBe("quote-a");
    expect(c.lowestAdjusted).not.toBe("quote-a");
  });
  it("generates targeted contractor questions", () => {
    expect(questionsForContractor(A, boq).join(" ")).toContain("איטום");
  });
  it("parses pasted quote text and maps to BOQ keys", () => {
    const p = parseQuoteText("איטום רצפה – 3,000\nריצוף – 4,000\nסה\"כ 7,000\nהמחירים לא כולל מע\"מ");
    expect(p.items.map((i) => i.boqKey)).toEqual(["waterproofing", "floor_tiling"]);
    expect(p.vat).toBe("excluded");
  });
});

describe("forecast", () => {
  const input = (q = A) => { const c = compareQuotes([q], boq); return { budget: ils(35000), quoteTotalInclVat: c.normalized[q.id].inclVat, baseAllowanceInclVat: c.analyses[q.id].allowanceInclVat, changeOrders: [] as ChangeOrder[], paid: 0 }; };
  it("cheapest quote yields a higher forecast than B", () => {
    const fa = computeForecast(input(A), DEFAULT_ASSUMPTIONS.expected), fb = computeForecast(input(B), DEFAULT_ASSUMPTIONS.expected);
    expect(fa.forecastFinal).toBeGreaterThan(fb.forecastFinal);
    expect(fa.status).toBe("over");
  });
  it("scenarios are ordered optimistic < expected < high", () => {
    const s = computeScenarios(input(B));
    expect(s.optimistic.forecastFinal).toBeLessThan(s.expected.forecastFinal); expect(s.expected.forecastFinal).toBeLessThan(s.high.forecastFinal);
  });
  it("only approved change orders count and contingency is not applied to them", () => {
    const cos: ChangeOrder[] = [{ id: "1", title: "x", amountAgorot: ils(1000), status: "approved", createdAt: "" }, { id: "2", title: "y", amountAgorot: ils(5000), status: "pending", createdAt: "" }, { id: "3", title: "z", amountAgorot: ils(700), status: "rejected", createdAt: "" }];
    const base = computeForecast(input(C), DEFAULT_ASSUMPTIONS.expected);
    const withCo = computeForecast({ ...input(C), changeOrders: cos }, DEFAULT_ASSUMPTIONS.expected);
    expect(withCo.forecastFinal - base.forecastFinal).toBe(ils(1000));
    expect(withCo.contingency).toBe(base.contingency);
  });
  it("payments do not increase the forecast (no double counting)", () => {
    const a = computeForecast(input(C), DEFAULT_ASSUMPTIONS.expected), b = computeForecast({ ...input(C), paid: ils(10000) }, DEFAULT_ASSUMPTIONS.expected);
    expect(b.forecastFinal).toBe(a.forecastFinal); expect(b.outstanding).toBe(a.outstanding - ils(10000));
  });
  it("lines sum to forecast final", () => {
    const f = computeForecast(input(A), DEFAULT_ASSUMPTIONS.high);
    expect(f.lines.reduce((s, l) => s + l.amount, 0)).toBe(f.forecastFinal);
  });
});

describe("invoice reconciliation", () => {
  it("flags amounts above contract and items outside it; unconfirmed invoices don't affect financials", () => {
    const inv = { id: "i", contractor: "x", vatIncluded: true, confirmed: false, lines: [{ description: "ריצוף", boqKey: "floor_tiling", amountAgorot: ils(4000) }, { description: "עבודה נוספת", boqKey: null, amountAgorot: ils(900) }, { description: "חשמל", boqKey: "electrical", amountAgorot: ils(1900) }] };
    const r = reconcileInvoice(inv, B, []);
    expect(r.lines.map((l) => l.status)).toEqual(["exceeds_contract", "not_in_contract", "within_contract"]);
    expect(r.unapprovedExtra).toBe(ils(700) + ils(900));
    expect(r.affectsFinancials).toBe(false);
  });
});

describe("calculator", () => {
  it("returns ordered economy<standard<premium and flags demo data", () => {
    const r = calculateRenovation({ roomType: "bathroom", areaSqm: 6, category: "bathroom", finish: "standard", regionId: "center" });
    expect(r.levels.economy.mid).toBeLessThan(r.levels.standard.mid); expect(r.levels.standard.mid).toBeLessThan(r.levels.premium.mid);
    expect(r.assumptions[0]).toContain("להמחשה");
    expect(r.totalMin).toBeLessThan(r.totalMax);
  });
  it("region multiplier and budget check", () => {
    const a = calculateRenovation({ roomType: "living", areaSqm: 28, category: "flooring", finish: "standard", regionId: "tel_aviv" });
    const b = calculateRenovation({ roomType: "living", areaSqm: 28, category: "flooring", finish: "standard", regionId: "south", budgetAgorot: 1 });
    expect(a.levels.standard.mid).toBeGreaterThan(b.levels.standard.mid); expect(b.budgetStatus).toBe("over");
  });
});

import { amountsInLine, parseQuoteDocument } from "@/lib/extract/quote-parser";
describe("quote text parser (deterministic, not AI)", () => {
  const DOC = `הצעת מחיר – שיפוץ חדר רחצה
פירוק ריצוף וחיפוי קיים – 2,500 ₪
איטום רצפה וקירות כולל בדיקת הצפה  3,200
אינסטלציה: 4,300 ש"ח
ריצוף 6 מ"ר פורצלן 60x60 - 3,900
חיפוי קירות 25 מ"ר   6,800
כלים סניטריים (אסלה, כיור, סוללות) 6,200
סה"כ 26,900 ש"ח לפני מע"מ
אחריות 3 שנים על העבודה
משך העבודה: 18 ימי עבודה
תנאי תשלום: 20% מקדמה, 60% לפי אבני דרך, 20% בסיום
תוקף ההצעה עד 15/01/2027
לא כולל פינוי פסולת`;
  it("ignores quantities/units when reading prices", () => {
    expect(amountsInLine("ריצוף 6 מ\"ר פורצלן - 3,900")).toEqual([390000]);
    expect(amountsInLine("אחריות 36 חודשים")).toEqual([]);
    expect(amountsInLine("מע\"מ 18% 4,842")).toEqual([484200]);
  });
  it("extracts items, keys, totals and terms", () => {
    const p = parseQuoteDocument(DOC);
    expect(p.items.map((i) => i.boqKey)).toEqual(["demolition", "waterproofing", "plumbing", "floor_tiling", "wall_tiling", "fixtures"]);
    expect(p.items.map((i) => i.totalAgorot / 100)).toEqual([2500, 3200, 4300, 3900, 6800, 6200]);
    expect(p.statedTotalAgorot).toBe(2690000);
    expect(p.vat).toBe("excluded");
    expect(p.warrantyMonths).toBe(36);
    expect(p.durationDays).toBe(18);
    expect(p.paymentTerms).toContain("20% מקדמה");
    expect(p.validUntil).toBe("2027-01-15");
    expect(p.exclusions.join(" ")).toContain("פינוי פסולת");
    expect(p.warnings.join(" ")).not.toContain("שונה מהסה");
  });
  it("warns when stated total does not match, and flags VAT-inclusive totals", () => {
    expect(parseQuoteDocument("ריצוף 1,000\nאיטום 1,000\nסה\"כ 5,000").warnings.join(" ")).toContain("שונה מהסה");
    const w = parseQuoteDocument("ריצוף 10,000\nסה\"כ 11,800");
    expect(w.vat).toBe("excluded");
    expect(w.warnings.join(" ")).toContain("במע");
  });
  it("returns no items and a warning for empty input", () => {
    const p = parseQuoteDocument("שלום, תודה על הפנייה");
    expect(p.items).toHaveLength(0); expect(p.warnings.length).toBeGreaterThan(0);
  });
});

import { answerQuestion } from "@/lib/assistant";
describe("rule-based assistant", () => {
  const prop2 = createDemoProperty(), proj = createDemoProject(prop2);
  it("answers tile quantity from the BOQ incl. waste on materials only", () => {
    const a = answerQuestion('כמה מ"ר ריצוף נדרשים?', proj, prop2);
    expect(a.understood).toBe(true);
    expect(a.lines.map((l) => l.text).join(" ")).toContain("6 מ\"ר נטו");
    expect(a.lines.some((l) => l.text.includes("6.6"))).toBe(true);
  });
  it("tags lines by basis and flags missing work per quote", () => {
    const a = answerQuestion("מה חסר בהצעות המחיר?", proj, prop2);
    expect(a.lines.some((l) => l.basis === "verified" && l.text.includes("איטום"))).toBe(true);
  });
  it("is honest when it does not understand", () => {
    const a = answerQuestion("מה מזג האוויר?", proj, prop2);
    expect(a.understood).toBe(false);
  });
  it("answers payments, invoices, change orders and milestones from project data only", () => {
    const withData = { ...proj, payments: [{ id: "p1", label: "מקדמה", amountAgorot: 500_000, date: "2026-12-01" }], milestones: [{ id: "m1", title: "איטום", dueDate: "2026-12-30", done: false }], changeOrders: [{ id: "c1", title: "תוספת נקודת חשמל", amountAgorot: 30_000, status: "pending" as const, createdAt: "2026-12-02" }] };
    expect(answerQuestion("כמה שילמתי עד עכשיו?", withData, prop2).lines[0].text).toContain("5,000");
    expect(answerQuestion("מה מצב אבני הדרך?", withData, prop2).lines.map((l) => l.text).join(" ")).toContain("איטום");
    expect(answerQuestion("אילו שינויים יש?", withData, prop2).lines.map((l) => l.text).join(" ")).toContain("ממתינים");
    expect(answerQuestion("יש חשבוניות?", proj, prop2).understood).toBe(true);
  });
  it("drafts a waterproofing question", () => {
    expect(answerQuestion("נסח לי שאלה לקבלן לגבי האיטום", proj, prop2).lines[0].text).toContain("בדיקת הצפה");
  });
});
