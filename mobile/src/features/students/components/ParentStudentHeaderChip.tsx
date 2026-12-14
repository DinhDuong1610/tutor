import { useStudents } from "@/features/students/api";
import { studentChoices, useOptionalSelectedStudent } from "@/features/students/selection";
import { StudentSwitcher } from "@/shared/ui/StudentSwitcher";

type Props = {
  onManageStudents: () => void;
  onAddStudent?: () => void;
  /** Optional override when another child's card is being edited/highlighted. */
  disabled?: boolean;
};

/**
 * Compact `StudentChip` + bottom sheet for top-level parent headers (PH02, PH03, PH06, PH09, COM01).
 * Reads the shared `SelectedStudentProvider` so switching the child updates every parent screen;
 * safely renders `null` when standalone tests mount without `SelectedStudentProvider`.
 */
export function ParentStudentHeaderChip({ onManageStudents, onAddStudent, disabled }: Props) {
  const studentsQuery = useStudents();
  const items = studentsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const state = useOptionalSelectedStudent(items);

  if (!state?.selected) return null;

  return (
    <StudentSwitcher
      variant="chip"
      choices={studentChoices(items)}
      selectedId={state.selected.id}
      onSelect={state.select}
      onManage={onManageStudents}
      onAddStudent={onAddStudent}
      disabled={disabled}
    />
  );
}
