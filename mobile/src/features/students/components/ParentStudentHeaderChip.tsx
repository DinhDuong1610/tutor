import { useStudents } from "@/features/students/api";
import { studentChoices, useSelectedStudent } from "@/features/students/selection";
import { StudentSwitcher } from "@/shared/ui/StudentSwitcher";

type Props = {
  onManageStudents: () => void;
  onAddStudent?: () => void;
};

/**
 * Compact `StudentChip` + bottom sheet for top-level parent headers (PH02, PH03, PH06, PH09, COM01).
 * Reads the shared `SelectedStudentProvider` so switching the child updates every parent screen.
 */
export function ParentStudentHeaderChip({ onManageStudents, onAddStudent }: Props) {
  const studentsQuery = useStudents();
  const items = studentsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const { selected, select } = useSelectedStudent(items);

  if (!selected) return null;

  return (
    <StudentSwitcher
      variant="chip"
      choices={studentChoices(items)}
      selectedId={selected.id}
      onSelect={select}
      onManage={onManageStudents}
      onAddStudent={onAddStudent}
    />
  );
}
