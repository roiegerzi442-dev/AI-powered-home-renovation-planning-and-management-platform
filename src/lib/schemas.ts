import type { SavedInvoice } from "./invoice";
import { z } from "zod";

export const ROOM_TYPES = ["living", "kitchen", "bedroom", "office", "bathroom", "toilet", "hallway", "balcony", "other"] as const;
export const ROOM_TYPE_LABEL: Record<(typeof ROOM_TYPES)[number], string> = {
  living: "סלון", kitchen: "מטבח", bedroom: "חדר שינה", office: "חדר עבודה", bathroom: "חדר רחצה", toilet: "שירותים", hallway: "מסדרון", balcony: "מרפסת", other: "אחר",
};
export const WORK_CATEGORIES = ["flooring", "painting", "plaster", "plumbing", "electrical", "kitchen", "bathroom", "waterproofing", "carpentry", "demolition", "waste_removal", "drywall", "doors_windows", "complete"] as const;
export const WORK_LABEL: Record<(typeof WORK_CATEGORIES)[number], string> = {
  flooring: "ריצוף", painting: "צבע", plaster: "טיח", plumbing: "אינסטלציה", electrical: "חשמל", kitchen: "שיפוץ מטבח", bathroom: "שיפוץ חדר רחצה", waterproofing: "איטום", carpentry: "נגרות", demolition: "הריסה ופירוק", waste_removal: "פינוי פסולת", drywall: "גבס", doors_windows: "דלתות וחלונות", complete: "שיפוץ כולל",
};
export const FINISH_LEVELS = ["economy", "standard", "premium"] as const;
export const FINISH_LABEL: Record<(typeof FINISH_LEVELS)[number], string> = { economy: "חסכוני", standard: "סטנדרטי", premium: "פרימיום" };

export const roomTypeSchema = z.enum(ROOM_TYPES);
export const workCategorySchema = z.enum(WORK_CATEGORIES);
export const finishLevelSchema = z.enum(FINISH_LEVELS);
export const verificationSchema = z.enum(["verified", "ai_candidate", "unverified"]);

export const pointSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
export const openingSchema = z.object({
  id: z.string(), kind: z.enum(["door", "window"]),
  widthM: z.number().positive("הרוחב חייב להיות חיובי").max(10), heightM: z.number().positive("הגובה חייב להיות חיובי").max(5), label: z.string().optional(),
});

export const roomSchema = z.object({
  id: z.string(), propertyId: z.string(),
  name: z.string().min(1, "יש להזין שם חדר").max(60),
  type: roomTypeSchema,
  polygon: z.array(pointSchema).min(3),
  lengthM: z.number().positive(), widthM: z.number().positive(), areaSqm: z.number().positive(), perimeterM: z.number().positive(),
  ceilingHeightM: z.number().min(1.8, "גובה תקרה נמוך מדי").max(6),
  openings: z.array(openingSchema),
  infrastructureNotes: z.string().default(""),
  photos: z.array(z.string()).default([]),
  history: z.array(z.string()).default([]),
  verification: verificationSchema,
});

export const propertySchema = z.object({
  id: z.string(),
  name: z.string().min(2, "יש להזין שם נכס").max(80),
  address: z.string().min(2, "יש להזין כתובת"),
  city: z.string().min(2, "יש להזין עיר"),
  type: z.enum(["apartment", "house", "penthouse", "garden_apartment", "other"]),
  floor: z.number().int().min(-3).max(80),
  totalAreaSqm: z.number().positive("השטח חייב להיות חיובי").max(2000),
  roomsCount: z.number().min(1).max(30),
  constructionYear: z.number().int().min(1900).max(2100),
  defaultCeilingHeightM: z.number().min(1.8).max(6),
  plan: z.object({ widthM: z.number().positive(), heightM: z.number().positive(), source: z.enum(["demo", "upload", "none"]), fileName: z.string().optional(), calibrated: z.boolean(), imageDataUrl: z.string().optional(), storagePath: z.string().optional(), mimeType: z.string().optional() }),
  rooms: z.array(roomSchema),
  history: z.array(z.object({ date: z.string(), title: z.string(), description: z.string() })),
  documents: z.array(z.object({ name: z.string(), kind: z.string() })).default([]),
});
export const propertyFormSchema = propertySchema.pick({ name: true, address: true, city: true, type: true, floor: true, totalAreaSqm: true, roomsCount: true, constructionYear: true, defaultCeilingHeightM: true });

export const boqItemSchema = z.object({
  id: z.string(), key: z.string(), category: z.string(), description: z.string(), unit: z.string(),
  quantity: z.number().nonnegative(), materialQuantity: z.number().nonnegative().nullable(), wastePct: z.number().min(0).max(0.5),
  laborUnit: z.tuple([z.number(), z.number()]), materialUnit: z.tuple([z.number(), z.number()]).nullable(),
  quantitySource: z.enum(["measured", "derived", "lump_estimate", "user"]),
  confidence: z.enum(["high", "medium", "low"]),
  verification: z.enum(["auto", "needs_confirmation", "confirmed"]),
  notes: z.string().default(""), roomIds: z.array(z.string()),
});

export const quoteItemSchema = z.object({
  id: z.string(), boqKey: z.string().nullable(), description: z.string().min(1), totalAgorot: z.number().int().nonnegative(),
  materialsAgorot: z.number().int().nonnegative().optional(), laborAgorot: z.number().int().nonnegative().optional(),
  spec: z.string().optional(), note: z.string().optional(), unclear: z.boolean().optional(),
});
export const quoteSchema = z.object({
  id: z.string(), contractorName: z.string().min(1), source: z.enum(["marketplace_demo", "external", "marketplace"]), verifiedContractor: z.boolean().default(false), contractorId: z.string().optional(),
  items: z.array(quoteItemSchema), vat: z.enum(["included", "excluded", "unspecified"]),
  warrantyMonths: z.number().int().nonnegative().nullable(), paymentTerms: z.string(), durationDays: z.number().int().positive().nullable(),
  exclusions: z.array(z.string()), validUntil: z.string().nullable(), notes: z.string().default(""), sourceDocument: z.string().optional(),
});

export const changeOrderSchema = z.object({ id: z.string(), title: z.string().min(1), amountAgorot: z.number().int(), status: z.enum(["pending", "approved", "rejected"]), createdAt: z.string() });

export const assumptionsSchema = z.object({
  contingencyPct: z.number().min(0).max(0.5), priceDriftPct: z.number().min(0).max(0.5), allowanceFactor: z.number().min(0).max(3), unclearFactor: z.number().min(0).max(1),
});

export type RoomType = z.infer<typeof roomTypeSchema>;
export type WorkCategory = z.infer<typeof workCategorySchema>;
export type FinishLevel = z.infer<typeof finishLevelSchema>;
export type Room = z.infer<typeof roomSchema>;
export type Property = z.infer<typeof propertySchema>;
export type PropertyForm = z.infer<typeof propertyFormSchema>;
export type BoqItem = z.infer<typeof boqItemSchema>;
export type Quote = z.infer<typeof quoteSchema>;
export type QuoteItem = z.infer<typeof quoteItemSchema>;
export type ChangeOrder = z.infer<typeof changeOrderSchema>;
export type Assumptions = z.infer<typeof assumptionsSchema>;

export type RoomSnapshot = { roomId: string; name: string; type: RoomType; areaSqm: number; perimeterM: number; lengthM: number; widthM: number; ceilingHeightM: number; grossWallSqm: number; netWallSqm: number; openings: Room["openings"]; verification: Room["verification"]; takenAt: string };
export type ProjectPhoto = { id: string; kind: "current" | "inspiration"; label: string; dataUrl: string; storagePath?: string };
export type Milestone = { id: string; title: string; dueDate: string; done: boolean };
export type Payment = { id: string; label: string; amountAgorot: number; date: string };
export type Project = {
  id: string; name: string; propertyId: string; propertyName: string; roomIds: string[]; snapshot: RoomSnapshot[];
  scope: WorkCategory[]; notes: string; finish: FinishLevel; budgetAgorot: number; startDate: string; endDate: string;
  photos: ProjectPhoto[]; photoAnalysis: PhotoAnalysis | null; boq: BoqItem[]; boqConfirmed: boolean;
  quotes: Quote[]; selectedQuoteId: string | null; assumptions: Assumptions; changeOrders: ChangeOrder[]; payments: Payment[]; milestones: Milestone[]; invoices?: SavedInvoice[];
  status: "draft" | "planning" | "quotes" | "active" | "done"; createdAt: string; completedAt?: string; isDemoSample?: boolean;
};
export type PhotoAnalysis = { simulated: boolean; model: string; observations: { text: string; confidence: "high" | "medium" | "low" }[]; needsProfessionalInspection: string[]; disclaimer: string };
