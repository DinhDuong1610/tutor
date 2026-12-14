// CL01 Lớp học / Danh sách lớp của con (UC07; FR-19; OP-27). Thiết kế: docs/design/ui/screens/CL01.md
import type { components } from "@tutorbridge/api-client";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { TextAction } from "@/features/needs/components/NeedCardView";
import { useStudents } from "@/features/students/api";
import { studentChoices, useSelectedStudent } from "@/features/students/selection";
import { Button } from "@/shared/ui/Button";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryBody, QueryScreen } from "@/shared/ui/QueryScreen";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StudentSwitcher } from "@/shared/ui/StudentSwitcher";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useClassList, useTutorName } from "../api";
import { sessionWhen } from "../cycle";
import { CLASS_LABELS } from "../labels";

type ClassListItem = components["schemas"]["ClassListItem"];
type StudentItem = { id: string; displayName: string; grade: number };

type Props = {
  onAddStudent: () => void;
  onManageStudents: () => void;
  /** "Xem lớp": CL01 of that class. */
  onOpenClass: (classId: string) => void;
};

/** The parent's classes of the child being viewed; the tutor side has no list frame (Đính, #73, 01/12/2026). */
export function ClassListScreen(props: Props) {
  const students = useStudents();
  return (
    <QueryScreen title="Lớp học" query={students} placesStaleNotice>
      {(data, staleNotice) => <Classes {...props} items={data.pages.flatMap((page) => page.items)} staleNotice={staleNotice} />}
    </QueryScreen>
  );
}

function Classes({ items, staleNotice, onAddStudent, onManageStudents, onOpenClass }: Props & { items: StudentItem[]; staleNotice: ReactNode }) {
  const { selected, select } = useSelectedStudent(items);

  if (!selected) {
    // Without a child every parent tab leads to PH02 with this reminder (05-dieu-huong-luong.md), as on PH03.
    return (
      <ScrollView contentContainerStyle={styles.content}>
        {staleNotice}
        <Notice tone="info" message="Tạo hồ sơ cho con trước. Mọi việc tìm gia sư, lịch và lớp đều gắn với một con." />
        <Button singleLine title="Thêm hồ sơ con" onPress={onAddStudent} />
      </ScrollView>
    );
  }

  return (
    // Keyed by the child: changing child starts a fresh list, never the previous child's (AC-UC02-01).
    <ChildClasses
      key={selected.id}
      student={selected}
      header={
        <>
          <StudentSwitcher choices={studentChoices(items)} selectedId={selected.id} onSelect={select} onManage={onManageStudents} />
          {staleNotice ? <View style={styles.padded}>{staleNotice}</View> : null}
        </>
      }
      onOpenClass={onOpenClass}
    />
  );
}

function ChildClasses({ student, header, onOpenClass }: { student: StudentItem; header: ReactNode; onOpenClass: (classId: string) => void }) {
  const classes = useClassList(student.id);
  const loaded = classes.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <ScrollView style={styles.area} contentContainerStyle={styles.content}>
      {header}
      <View style={styles.padded}>
        <QueryBody
          query={classes}
          empty={{
            when: () => classes.data !== undefined && loaded.length === 0,
            message: `${student.displayName} chưa có lớp nào. Lớp sẽ hiện ở đây sau khi gia sư chấp nhận đề nghị.`,
          }}
        >
          {() => (
            <View style={styles.list}>
              {loaded.map((item) => (
                <ClassCard key={item.class.id} item={item} onOpen={() => onOpenClass(item.class.id)} />
              ))}
              {classes.hasNextPage ? (
                <TextAction title="Xem thêm" disabled={classes.isFetchingNextPage} onPress={() => void classes.fetchNextPage()} />
              ) : null}
            </View>
          )}
        </QueryBody>
      </View>
    </ScrollView>
  );
}

/**
 * Đính's proposal A (#73, 01/12/2026): only what listClasses gives plus the tutor's name, which shares its
 * cache with CL01. No listSessions per class: the whole cycle is on CL01.
 */
function ClassCard({ item, onOpen }: { item: ClassListItem; onOpen: () => void }) {
  const { class: cls, nextSession } = item;
  // A failed read of the name leaves "với {gia sư}" out, as on CL01 and CL02.
  const tutorName = useTutorName(cls.tutorId).data;
  const label = CLASS_LABELS[cls.state];
  return (
    <PaperCard style={styles.card}>
      {label ? <StatusLabel {...label} /> : null}
      <Text style={styles.title}>{tutorName ? `Toán 8 với ${tutorName}` : "Toán 8"}</Text>
      <Text style={styles.muted}>{`${cls.durationMinutes} phút / buổi`}</Text>
      {nextSession ? <Text style={styles.next}>{`Buổi tới: ${sessionWhen(nextSession)}`}</Text> : null}
      <LinkButton title="Xem lớp" align="start" onPress={onOpen} />
    </PaperCard>
  );
}

const styles = StyleSheet.create({
  // Undoes QueryScreen's padding so the switcher bar spans the screen, as on PH03; the rest keeps it.
  area: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  content: { gap: spacing.md, paddingBottom: spacing.md },
  padded: { paddingHorizontal: spacing.md },
  list: { gap: spacing.md },
  card: { gap: spacing.xs },
  title: { ...typography.bodyStrong, color: colors.text },
  muted: { ...typography.body, color: colors.textMuted },
  next: { ...typography.body, color: colors.text },
});
