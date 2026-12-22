import type { PriceListItem } from "../catalog";
import type { Assumptions, ChangeOrder, FinishLevel, PhotoAnalysis, Project, ProjectPhoto, Property, PropertyForm, Quote, Room, WorkCategory } from "../schemas";

export type AppState = { properties: Property[]; projects: Project[]; wizard: WizardDraft | null; version: 1 };

export type WizardDraft = {
  step: number; propertyId: string | null; roomIds: string[]; scope: WorkCategory[]; notes: string; photos: ProjectPhoto[];
  finish: FinishLevel; budgetShekels: number; startDate: string; endDate: string; name: string; analysis?: PhotoAnalysis | null; condition?: string[];
};

export type NewProjectInput = Omit<WizardDraft, "step" | "budgetShekels"> & { propertyId: string; budgetAgorot: number; catalog?: readonly PriceListItem[] };
export type RoomPatch = Partial<Pick<Room, "name" | "type" | "polygon" | "ceilingHeightM" | "openings" | "infrastructureNotes" | "photos" | "lengthM" | "widthM" | "areaSqm" | "perimeterM">> & { verify?: boolean };

/** UI depends on this interface only. DemoRepository (localStorage) now; SupabaseRepository in Phase 2. */
export interface DataRepository {
  getState(): AppState;
  createProperty(form: PropertyForm): Property;
  updateProperty(id: string, patch: Partial<PropertyForm>): Property;
  deleteProperty(id: string): void;
  /** Sets/replaces the floor plan. Changing real-world size recomputes all room metrics and marks rooms unverified (never silently trusted). */
  setPlan(propertyId: string, plan: Property["plan"]): Property;
  updateRoom(propertyId: string, roomId: string, patch: RoomPatch): Room;
  addRoom(propertyId: string, room: Pick<Room, "name" | "type" | "polygon" | "ceilingHeightM"> & { verification?: Room["verification"] }): Room;
  deleteRoom(propertyId: string, roomId: string): void;
  createProject(input: NewProjectInput): Project;
  updateProject(id: string, patch: Partial<Project>): Project;
  addQuote(projectId: string, quote: Quote): Project;
  selectQuote(projectId: string, quoteId: string | null): Project;
  setAssumptions(projectId: string, a: Assumptions): Project;
  addChangeOrder(projectId: string, title: string, amountAgorot: number): Project;
  setChangeOrderStatus(projectId: string, id: string, status: ChangeOrder["status"]): Project;
  saveWizard(d: WizardDraft | null): void;
  reset(): void;
}
