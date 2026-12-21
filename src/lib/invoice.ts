import { addVat, DEFAULT_VAT_RATE, sum, type Agorot } from "./money";
import type { ChangeOrder, Quote } from "./schemas";

export type InvoiceLine = { description: string; boqKey: string | null; amountAgorot: Agorot };
export type Invoice = { id: string; contractor: string; lines: InvoiceLine[]; vatIncluded: boolean; confirmed: boolean };
export type SavedInvoice = Omit<Invoice, "contractor"> & { createdAt: string };

export function invoiceTotal(invoice: Pick<Invoice, "lines" | "vatIncluded">) {
  return sum(invoice.lines.map((line) => invoice.vatIncluded ? line.amountAgorot : addVat(line.amountAgorot)));
}

export type LineStatus = "within_contract" | "exceeds_contract" | "not_in_contract" | "covered_by_change_order";
export type ReconciledLine = InvoiceLine & { status: LineStatus; contractAmount: Agorot | null; variance: Agorot };

/**
 * Reconcile an invoice against contracted items + approved change orders.
 * Unconfirmed invoices must NOT affect financial records — callers should check `confirmed` first.
 */
export function reconcileInvoice(inv: Invoice, quote: Quote, changeOrders: ChangeOrder[], rate = DEFAULT_VAT_RATE) {
  const toIncl = (a: Agorot, quoteIncl: boolean) => (quoteIncl ? a : addVat(a, rate));
  const quoteIncl = quote.vat === "included";
  const approvedCO = changeOrders.filter((c) => c.status === "approved");
  const lines: ReconciledLine[] = inv.lines.map((l) => {
    const invAmt = inv.vatIncluded ? l.amountAgorot : addVat(l.amountAgorot, rate);
    const contracted = l.boqKey ? quote.items.filter((i) => i.boqKey === l.boqKey) : [];
    if (contracted.length) {
      const c = toIncl(sum(contracted.map((i) => i.totalAgorot)), quoteIncl);
      return { ...l, amountAgorot: invAmt, status: invAmt > c ? "exceeds_contract" : "within_contract", contractAmount: c, variance: invAmt - c };
    }
    const co = approvedCO.find((c) => c.title === l.description);
    if (co) return { ...l, amountAgorot: invAmt, status: "covered_by_change_order", contractAmount: co.amountAgorot, variance: invAmt - co.amountAgorot };
    return { ...l, amountAgorot: invAmt, status: "not_in_contract", contractAmount: null, variance: invAmt };
  });
  const total = sum(lines.map((l) => l.amountAgorot));
  const flagged = lines.filter((l) => l.status === "exceeds_contract" || l.status === "not_in_contract");
  return { lines, totalInclVat: total, flagged, unapprovedExtra: sum(flagged.map((l) => Math.max(0, l.variance))), affectsFinancials: inv.confirmed };
}
