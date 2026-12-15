/**
 * The latest real audit verification in this browser tab, per school, shared
 * by the Evidence screen, the printable pack and the JSON export. Keyed by
 * school, so switching schools never shows one school's result on another.
 * The demo's "change one event" result is never stored here.
 */
import { useSyncExternalStore } from "react";
import type { AuditVerdict } from "~/lib/backend";

type Stored = AuditVerdict & { at: number };
const verdicts = new Map<string, Stored>();
const listeners = new Set<() => void>();
let version = 0;

export function storeVerdict(schoolId: string, v: AuditVerdict) {
  verdicts.set(schoolId, { ...v, at: Date.now() });
  version++;
  for (const l of listeners) l();
}

export function useStoredVerdict(schoolId: string | undefined): Stored | null {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => version,
  );
  return (schoolId && verdicts.get(schoolId)) || null;
}
