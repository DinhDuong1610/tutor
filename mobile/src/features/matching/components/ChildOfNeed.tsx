import { StudentPill } from "@/shared/ui/StudentSwitcher";

type Child = { id: string; displayName: string; grade: number };

/** A need is scoped to one child: its identity is read-only (U2a, FK-16). */
export function ChildOfNeed({
  students,
  childId,
}: {
  students: Child[];
  childId: string;
  onOtherChild: () => void;
  onManageStudents: () => void;
}) {
  const child = students.find((student) => student.id === childId);
  return child ? <StudentPill name={child.displayName} grade={child.grade} /> : null;
}
