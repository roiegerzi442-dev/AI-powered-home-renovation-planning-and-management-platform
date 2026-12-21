import type { Quote } from "../schemas";
import type { ParsedDocument } from "./quote-parser";

/** Turns a parsed document into a CANDIDATE external quote. The user reviews it before it joins any comparison. */
export function quoteFromParsed(contractorName: string, p: ParsedDocument, source: "pasted-text" | "document" = "pasted-text"): Quote {
  const id = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `ext-${Date.now()}`;
  return {
    id, contractorName, source: "external", verifiedContractor: false, vat: p.vat, warrantyMonths: p.warrantyMonths, paymentTerms: p.paymentTerms || "לא צוין", durationDays: p.durationDays,
    exclusions: p.exclusions, validUntil: p.validUntil, sourceDocument: source,
    notes: "חולץ מטקסט באמצעות פענוח כללים (ללא AI). יש לבדוק מול המסמך המקורי.",
    items: p.items.map((it, n) => ({ id: `${id}-${n}`, boqKey: it.boqKey, description: it.description, totalAgorot: it.totalAgorot })),
  };
}
