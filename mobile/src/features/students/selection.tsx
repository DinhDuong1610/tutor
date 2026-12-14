import { createContext, useContext, useState, type ReactNode } from "react";
import type { StudentChoice } from "@/shared/ui/StudentSwitcher";

type Selection = { selectedId: string | null; select: (studentId: string) => void };

const SelectedStudent = createContext<Selection | null>(null);

/**
 * The child the parent is looking at (StudentSwitcher, 05-dieu-huong-luong.md). Held by the parent
 * area's layout so every PH screen shows the same child. In memory only: nothing is kept on the device,
 * and signing out unmounts the area.
 */
export function SelectedStudentProvider({ children }: { children: ReactNode }) {
  const [selectedId, select] = useState<string | null>(null);
  return <SelectedStudent.Provider value={{ selectedId, select }}>{children}</SelectedStudent.Provider>;
}

/**
 * Same as `useSelectedStudent`, returning `null` when rendered outside `SelectedStudentProvider`
 * (e.g. standalone screen unit tests).
 */
export function useOptionalSelectedStudent<T extends { id: string }>(students: readonly T[]) {
  const selection = useContext(SelectedStudent);
  if (!selection) return null;
  const selected = students.find((student) => student.id === selection.selectedId) ?? students[0];
  return { selected, select: selection.select };
}

/**
 * The chosen child among the parent's children as the server listed them. Nothing chosen yet, or a
 * child no longer in the list (deleted, another session), falls back to the first one.
 */
export function useSelectedStudent<T extends { id: string }>(students: readonly T[]) {
  const selection = useOptionalSelectedStudent(students);
  if (!selection) {
    throw new Error("useSelectedStudent needs SelectedStudentProvider (app/parent/_layout.tsx)");
  }
  return selection;
}

/** The switcher's choices for the parent's children, as PH01 shows them. */
export function studentChoices(
  students: readonly { id: string; displayName: string; grade: number }[],
  /** PH01 only: ACTIVE classes per child. The sheet counts classes, not offers (Đính, #14 Q3, 01/12/2026). */
  activeClasses?: ReadonlyMap<string, number>,
): StudentChoice[] {
  return students.map((student) => {
    const count = activeClasses?.get(student.id) ?? 0;
    return {
      id: student.id,
      name: student.displayName,
      label: `${student.displayName}, lớp ${student.grade}`,
      // Figma 18:471: "Lớp 8. Có 1 lớp đang học, 1 đề nghị đang chờ."; offers are left out (listOffers has no child filter).
      detail: count > 0 ? `Lớp ${student.grade}. Có ${count} lớp đang học.` : `Lớp ${student.grade}.`,
    };
  });
}
