"use client";
import { useStore } from "@/components/store";
export function useProject(id: string) {
  const { state } = useStore();
  const project = state.projects.find((p) => p.id === id) ?? null;
  const property = project ? state.properties.find((p) => p.id === project.propertyId) ?? null : null;
  return { project, property };
}
