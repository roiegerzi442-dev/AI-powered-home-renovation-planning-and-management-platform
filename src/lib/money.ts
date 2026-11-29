/** Money is stored as integer agorot (1 ILS = 100 agorot). Never use floats for stored money. */
export const DEFAULT_VAT_RATE = 0.18;

export type Agorot = number;

export const ils = (shekels: number): Agorot => Math.round(shekels * 100);
export const toIls = (a: Agorot): number => a / 100;

const fmt = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: 0 });
const fmtExact = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatILS(a: Agorot, opts: { exact?: boolean } = {}): string {
  return (opts.exact ? fmtExact : fmt).format(a / 100);
}

export function formatNumber(n: number, digits = 2): string {
  return new Intl.NumberFormat("he-IL", { maximumFractionDigits: digits }).format(n);
}

/** Add VAT to an ex-VAT amount (rounded to the agora). */
export const addVat = (exVat: Agorot, rate = DEFAULT_VAT_RATE): Agorot => Math.round(exVat * (1 + rate));
/** Strip VAT from an incl-VAT amount. */
export const stripVat = (inclVat: Agorot, rate = DEFAULT_VAT_RATE): Agorot => Math.round(inclVat / (1 + rate));
export const vatOf = (exVat: Agorot, rate = DEFAULT_VAT_RATE): Agorot => addVat(exVat, rate) - exVat;

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
export const pct = (amount: Agorot, p: number): Agorot => Math.round(amount * p);
