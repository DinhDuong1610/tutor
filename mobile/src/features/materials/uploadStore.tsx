import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { PickedMaterialFile } from "./pickFile";

type PendingEntry = { classId: string; file: PickedMaterialFile } | null;

type PendingContextValue = {
  pending: PendingEntry;
  setPending: (entry: PendingEntry) => void;
  clearPending: () => void;
};

const PendingMaterialContext = createContext<PendingContextValue | null>(null);

/**
 * Holds the file picked on GS06 until GS06's upload screen opens (in memory only, cleared on sign-out).
 * Screens that already hold an initial file (such as isolated tests) do not require the provider.
 */
export function PendingMaterialProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingEntry>(null);
  const clearPending = useCallback(() => setPending(null), []);
  return (
    <PendingMaterialContext.Provider value={{ pending, setPending, clearPending }}>
      {children}
    </PendingMaterialContext.Provider>
  );
}

export function usePendingMaterial() {
  return useContext(PendingMaterialContext);
}
