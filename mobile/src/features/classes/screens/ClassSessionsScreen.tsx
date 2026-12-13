// CL02 Lịch lớp và chi tiết buổi (UC07, UC08, UC09; FR-19, FR-20, FR-43). Thiết kế: docs/design/ui/screens/CL02.md
import { formatTime } from "@tutorbridge/shared";
import { useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStudents } from "@/features/students/api";
import { Button } from "@/shared/ui/Button";
import { LinkButton } from "@/shared/ui/LinkButton";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SessionCard } from "@/shared/ui/SessionCard";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { colors, minTouchSize, radius, shadows, spacing, typography } from "@/shared/ui/theme";
import { combine, useClass, useSessions, useTutorName } from "../api";
import { ClassChild } from "../components/ClassChild";
import type { Class } from "../labels";
import {
  classWeeks,
  dateBlock,
  dayMonth,
  fullDate,
  lastWeek,
  openingWeek,
  sessionLook,
  sessionsInWeek,
  vietnamDay,
  weekdayName,
  weekLabel,
  type ClassWeeks,
  type Session,
  type SessionLook,
} from "../weeks";

type Props = {
  classId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  /** Opens CL03 schedule changes list of this class. */
  onScheduleChanges?: (classId: string) => void;
  /** Opens CL03 create reschedule / makeup / cancel for a session. */
  onSessionChange?: (sessionId: string) => void;
  /** Tutor only: opens CL04 lesson log for a started session. */
  onSessionLog?: (sessionId: string) => void;
  /** Parent only: opens CL05 attendance confirmation for a started session. */
  onConfirmAttendance?: (sessionId: string) => void;
  /** Tutor only: opens GS08 preparation context for a future session. */
  onPreparePlan?: (sessionId: string) => void;
  /** Parent and tutor: opens CL06 published lesson for a non-cancelled session. */
  onViewLesson?: (sessionId: string) => void;
  /**
   * The parent chose another child in the switcher: the choice is kept and the screen leaves, since the class
   * belongs to one child (Đính, #260 review, 28/11/2026); the parent route opens that child's class list.
   */
  onOtherChild?: () => void;
  /** "Quản lý hồ sơ các con" in the switcher: PH02. Not a way back (Đính, #260 review). */
  onManageStudents?: () => void;
  /** For tests; the clock decides the opening week and which sessions are past. */
  now?: Date;
};

type Student = { id: string; displayName: string; grade: number };
type Loaded = {
  cls: Pick<Class, "id" | "studentId" | "tutorId" | "durationMinutes" | "state">;
  sessions: Session[];
  students: Student[];
};

export function ClassSessionsScreen(props: Props) {
  // Two components so a tutor never reads listStudents, which is the parent's own list.
  return props.role === "PARENT" ? <ParentSessions {...props} /> : <TutorSessions {...props} />;
}

function ParentSessions({
  classId,
  onBack,
  onScheduleChanges,
  onSessionChange,
  onConfirmAttendance,
  onViewLesson,
  onOtherChild,
  onManageStudents,
  now = new Date(),
}: Props) {
  const cls = useClass(classId);
  const sessions = useSessions(classId);
  const students = useStudents();
  const tutorName = useTutorName(cls.data?.tutorId).data;
  const data =
    cls.data && sessions.data && students.data
      ? { cls: cls.data, sessions: sessions.data, students: students.data.pages.flatMap((page) => page.items) }
      : undefined;
  return (
    <QueryScreen title="Lịch lớp" onBack={onBack} query={combine([cls, sessions, students], data)} placesStaleNotice>
      {(loaded, staleNotice) => (
        <Week
          loaded={loaded}
          parent
          tutorName={tutorName}
          now={now}
          staleNotice={staleNotice}
          onScheduleChanges={onScheduleChanges}
          onSessionChange={onSessionChange}
          onConfirmAttendance={onConfirmAttendance}
          onViewLesson={onViewLesson}
          onOtherChild={onOtherChild}
          onManageStudents={onManageStudents}
        />
      )}
    </QueryScreen>
  );
}

function TutorSessions({
  classId,
  onBack,
  onScheduleChanges,
  onSessionChange,
  onSessionLog,
  onPreparePlan,
  onViewLesson,
  now = new Date(),
}: Props) {
  const cls = useClass(classId);
  const sessions = useSessions(classId);
  const data = cls.data && sessions.data ? { cls: cls.data, sessions: sessions.data, students: [] } : undefined;
  return (
    <QueryScreen title="Lịch lớp" onBack={onBack} query={combine([cls, sessions], data)} placesStaleNotice>
      {(loaded, staleNotice) => (
        <Week
          loaded={loaded}
          parent={false}
          tutorName={undefined}
          now={now}
          staleNotice={staleNotice}
          onScheduleChanges={onScheduleChanges}
          onSessionChange={onSessionChange}
          onSessionLog={onSessionLog}
          onPreparePlan={onPreparePlan}
          onViewLesson={onViewLesson}
        />
      )}
    </QueryScreen>
  );
}

function Week({
  loaded,
  parent,
  tutorName,
  now,
  staleNotice,
  onScheduleChanges,
  onSessionChange,
  onSessionLog,
  onConfirmAttendance,
  onPreparePlan,
  onViewLesson,
  onOtherChild,
  onManageStudents,
}: {
  loaded: Loaded;
  parent: boolean;
  tutorName: string | undefined;
  now: Date;
  staleNotice: ReactNode;
  onScheduleChanges?: (classId: string) => void;
  onSessionChange?: (sessionId: string) => void;
  onSessionLog?: (sessionId: string) => void;
  onConfirmAttendance?: (sessionId: string) => void;
  onPreparePlan?: (sessionId: string) => void;
  onViewLesson?: (sessionId: string) => void;
  onOtherChild?: () => void;
  onManageStudents?: () => void;
}) {
  const weeks = classWeeks(loaded.sessions);
  const [week, setWeek] = useState(() => (weeks ? openingWeek(weeks, now) : 0));
  const [open, setOpen] = useState<Session | null>(null);
  const child = loaded.students.find((student) => student.id === loaded.cls.studentId);

  // Parent: "Toán 8 với Nguyễn Thị Lan". Tutor: the fixed scope, as in the Figma "Gia sư" frame; the
  // student's name comes with studentDisplayName (#97, OP-25).
  const classTitle = parent ? (tutorName ? `Toán 8 với ${tutorName}` : "Toán 8") : "Lớp Toán 8 đại số";
  const inCard = parent ? classTitle : "lớp Toán 8 đại số";
  const total = loaded.sessions.length;
  const openOrigin = open?.makeupForId ? loaded.sessions.find((s) => s.id === open.makeupForId) : undefined;

  return (
    <ScrollView style={styles.edgeToEdge} contentContainerStyle={styles.content}>
      {parent && child ? (
        <ClassChild students={loaded.students} childId={child.id} onOtherChild={onOtherChild} onManageStudents={onManageStudents} />
      ) : null}
      <View style={styles.padded}>
        {staleNotice}
        {weeks ? (
          <>
            <Text style={styles.lead}>
              {`${classTitle}, ${total} buổi từ ${dayMonth(weeks.firstDay)} đến ${fullDate(weeks.lastDay)}`}
            </Text>
            <LinkButton
              title="Đổi, hủy và học bù ›"
              align="start"
              onPress={() => onScheduleChanges?.(loaded.cls.id)}
            />
            <WeekBar weeks={weeks} week={week} last={lastWeek(weeks, now)} onChange={setWeek} />
            <SessionList
              sessions={sessionsInWeek(weeks, loaded.sessions, week)}
              total={total}
              durationMinutes={loaded.cls.durationMinutes}
              inCard={inCard}
              now={now}
              onOpen={setOpen}
            />
          </>
        ) : (
          <Text style={styles.lead}>Không có buổi nào trong tuần này.</Text>
        )}
      </View>
      {open ? (
        <SessionSheet
          session={open}
          originOrdinal={openOrigin?.ordinal}
          classState={loaded.cls.state}
          total={total}
          durationMinutes={loaded.cls.durationMinutes}
          classTitle={parent ? classTitle : "Toán 8 đại số"}
          childLabel={parent && child ? `${child.displayName}, lớp ${child.grade}` : undefined}
          parent={parent}
          now={now}
          look={sessionLook(open, now)}
          onSessionChange={(sessionId) => {
            setOpen(null);
            onSessionChange?.(sessionId);
          }}
          onSessionLog={(sessionId) => {
            setOpen(null);
            onSessionLog?.(sessionId);
          }}
          onConfirmAttendance={(sessionId) => {
            setOpen(null);
            onConfirmAttendance?.(sessionId);
          }}
          onPreparePlan={(sessionId) => {
            setOpen(null);
            onPreparePlan?.(sessionId);
          }}
          onViewLesson={(sessionId) => {
            setOpen(null);
            onViewLesson?.(sessionId);
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </ScrollView>
  );
}

function WeekBar({ weeks, week, last, onChange }: { weeks: ClassWeeks; week: number; last: number; onChange: (week: number) => void }) {
  return (
    // CL02 "Hành vi": the label on top, the two buttons on the row below.
    <View style={styles.weekBar}>
      <Text accessibilityRole="header" style={styles.weekLabel}>
        {weekLabel(weeks, week)}
      </Text>
      <View style={styles.weekButtons}>
        <TextAction title="Tuần trước" disabled={week <= 0} onPress={() => onChange(week - 1)} />
        <TextAction title="Tuần sau" disabled={week >= last} onPress={() => onChange(week + 1)} />
      </View>
    </View>
  );
}

function SessionList({
  sessions,
  total,
  durationMinutes,
  inCard,
  now,
  onOpen,
}: {
  sessions: Session[];
  total: number;
  durationMinutes: number;
  inCard: string;
  now: Date;
  onOpen: (session: Session) => void;
}) {
  if (sessions.length === 0) {
    return <Text style={styles.lead}>Không có buổi nào trong tuần này.</Text>;
  }
  return (
    <View style={styles.list}>
      {sessions.map((session) => (
        <SessionCard
          key={session.id}
          variant={sessionLook(session, now)}
          date={dateBlock(vietnamDay(session.during.start))}
          time={timeRange(session)}
          detail={`Buổi ${session.ordinal} trên ${total}. ${durationMinutes} phút, ${inCard}`}
          onPress={() => onOpen(session)}
        />
      ))}
    </View>
  );
}

const timeRange = (session: Session) => `${formatTime(session.during.start)}–${formatTime(session.during.end)}`;

// Session labels of `03`: SCHEDULED "Đã chốt" (success), CANCELLED "Đã hủy" (neutral); past is a look.
const SHEET_LABELS: Record<SessionLook, { label: string; tone: "success" | "neutral"; icon: "check_circle" | "event" }> = {
  scheduled: { label: "Đã chốt", tone: "success", icon: "check_circle" },
  past: { label: "Đã qua", tone: "neutral", icon: "event" },
  cancelled: { label: "Đã hủy", tone: "neutral", icon: "event" },
};

/** CL02 "Chi tiết buổi": a bottom sheet with links to CL03 (change/makeup) and tutor CL04 (lesson log). */
function SessionSheet({
  session,
  originOrdinal,
  classState,
  total,
  durationMinutes,
  classTitle,
  childLabel,
  parent,
  now,
  look,
  onSessionChange,
  onSessionLog,
  onConfirmAttendance,
  onPreparePlan,
  onViewLesson,
  onClose,
}: {
  session: Session;
  originOrdinal: number | undefined;
  classState: Class["state"];
  total: number;
  durationMinutes: number;
  classTitle: string;
  childLabel?: string;
  parent: boolean;
  now: Date;
  look: SessionLook;
  onSessionChange: (sessionId: string) => void;
  onSessionLog: (sessionId: string) => void;
  onConfirmAttendance?: (sessionId: string) => void;
  onPreparePlan?: (sessionId: string) => void;
  onViewLesson?: (sessionId: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const day = vietnamDay(session.during.start);
  const started = Date.parse(session.during.start) <= now.getTime();
  const ended = classState === "ENDED";
  const canRescheduleOrCancel = !ended && session.state === "SCHEDULED" && !started;
  const canMakeup = !ended && (session.state === "CANCELLED" || session.state === "ABSENT");
  const canOpenLog = !parent && started && session.state !== "CANCELLED";
  const canConfirmAttendance = parent && started && session.state !== "CANCELLED";
  const canPreparePlan = !parent && !ended && session.state === "SCHEDULED" && !started;
  const canViewLesson = session.state !== "CANCELLED";

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.fill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.handle} />
          <Text accessibilityRole="header" style={styles.sheetTitle}>{`Buổi ${session.ordinal} trên ${total}`}</Text>
          <StatusLabel {...SHEET_LABELS[look]} />
          <Field label="Thời gian" value={`${weekdayName(day)}, ${fullDate(day)}, ${timeRange(session)} (giờ Việt Nam)`} />
          <Field label="Thời lượng" value={`${durationMinutes} phút`} />
          <Field label="Lớp" value={classTitle} />
          {childLabel ? <Field label="Cho con" value={childLabel} /> : null}
          {session.makeupForId ? (
            <Field label="Học bù" value={originOrdinal ? `Học bù cho buổi ${originOrdinal}` : "Buổi học bù"} />
          ) : null}
          {canRescheduleOrCancel ? (
            <Button title="Đổi lịch hoặc hủy buổi" onPress={() => onSessionChange(session.id)} />
          ) : canMakeup ? (
            <Button title="Đề nghị học bù" onPress={() => onSessionChange(session.id)} />
          ) : null}
          {canPreparePlan && onPreparePlan ? (
            <Button variant="secondary" title="Soạn bài cho buổi" onPress={() => onPreparePlan(session.id)} />
          ) : null}
          {canViewLesson && onViewLesson ? (
            <Button variant="secondary" title="Bài soạn buổi học" onPress={() => onViewLesson(session.id)} />
          ) : null}
          {canOpenLog ? (
            <Button
              variant="secondary"
              title={ended ? "Xem nhật ký buổi học" : "Nhật ký chuyên môn"}
              onPress={() => onSessionLog(session.id)}
            />
          ) : null}
          {canConfirmAttendance && onConfirmAttendance ? (
            <Button
              variant={canMakeup ? "secondary" : "primary"}
              title="Xác nhận tham gia buổi"
              onPress={() => onConfirmAttendance(session.id)}
            />
          ) : null}
          <Button variant="secondary" title="Đóng" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </View>
  );
}

function TextAction({ title, onPress, disabled }: { title: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
    >
      <Text style={[styles.actionText, disabled && styles.actionDisabled]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Undoes QueryScreen's padding so the switcher bar spans the screen, as on PH01.
  edgeToEdge: { marginHorizontal: -spacing.md },
  content: { gap: spacing.md, paddingBottom: spacing.md },
  padded: { paddingHorizontal: spacing.md, gap: spacing.md },
  lead: { ...typography.body, color: colors.textMuted },
  list: { gap: spacing.sm },
  // v2 desk calendar strip (Figma `DeskCalendarStrip` 87:114, #278): the week switcher on a paper card.
  weekBar: {
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.card,
    boxShadow: shadows.paper,
  },
  weekLabel: { ...typography.bodyStrong, color: colors.text, textAlign: "center" },
  weekButtons: { flexDirection: "row", justifyContent: "space-between" },
  action: { minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center", paddingHorizontal: spacing.sm, borderRadius: radius.sm },
  actionPressed: { backgroundColor: colors.accentSurface },
  actionText: { ...typography.label, color: colors.primary },
  actionDisabled: { color: colors.textMuted },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: `${colors.text}66` }, // as ConfirmSheet
  fill: { flex: 1 },
  sheet: { gap: spacing.md, padding: spacing.md, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.background },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: radius.full, backgroundColor: colors.border },
  sheetTitle: { ...typography.heading, color: colors.text },
  fieldLabel: { ...typography.caption, color: colors.textMuted },
  fieldValue: { ...typography.body, color: colors.text },
});
