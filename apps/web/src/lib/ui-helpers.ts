import type { DocumentStatus, Role } from "./types";

export function canCompareRules(role: Role): boolean {
  return role === "faculty" || role === "admin";
}

export function canManageLifecycle(role: Role): boolean {
  return role === "admin";
}

export function isDraftOrUnpublished(status: DocumentStatus): boolean {
  return status !== "published";
}

export function formatScopeLabel(programme: string, regulation: string, batch: string): string {
  return `${programme} · ${regulation} · ${batch}`;
}
