// CL01 Chi tiết lớp, thỏa thuận, mục tiêu và kết thúc lớp (UC04, UC07, UC08; FR-17–19, FR-43).
// Thiết kế: docs/design/ui/screens/CL01.md
import type { components } from "@tutorbridge/api-client";
import { formatVnd } from "@tutorbridge/shared";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useStudents } from "@/features/students/api";
import { ClassHeader } from "../components/ClassHeader";
import { ClassFeedback } from "../components/ClassFeedback";
import { FolderTabs } from "@/shared/ui/FolderTabs";
import { ProgressRing } from "@/shared/ui/ProgressRing";
import { WashiNoteCard } from "@/shared/ui/WashiNoteCard";
import { Button } from "@/shared/ui/Button";
import { CycleStrip } from "@/shared/ui/CycleStrip";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { CLASS_LABELS } from "../labels";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { combine, useClass, useSessions, useTutorName } from "../api";
import { cycleHeading, cycleMarks, nextSession, sessionWhen } from "../cycle";
import type { Session } from "../weeks";

type Class = components["schemas"]["Class"];
type Student = { id: string; displayName: string; grade: number };

type Props = {
  classId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  /** "Xem lịch lớp": CL02 of this class. */
  onSessions: (classId: string) => void;
  /** Tutor only: switches to the "Học liệu" tab (GS06). */
  onMaterials?: (classId: string) => void;
  /** Opens CL03 schedule changes list for this class. */
  onScheduleChanges?: (classId: string) => void;
  /** Opens goal proposals and version history for this class (UC04 step 5). */
  onGoals?: (classId: string) => void;
  /** Opens PH10 progress screen for this class (UC13). */
  onProgress?: (classId: string) => void;
  /** Opens end-class confirmation flow (UC08, TX20). */
  onEndClass?: (classId: string) => void;
  /** The parent chose another child: the choice is kept and the screen leaves, as on CL02. */
  onOtherChild?: () => void;
  /** "Quản lý hồ sơ các con" in the switcher: PH02. */
  onManageStudents?: () => void;
  /** For tests; the clock decides the next session and which sessions are over. */
  now?: Date;
};

export function ClassDetailScreen(props: Props) {
  // Two components so a tutor never reads listStudents nor getTutorPublic, which are the parent's.
  return props.role === "PARENT" ? <ParentDetail {...props} /> : <TutorDetail {...props} />;
}

function ParentDetail({
  classId,
  onBack,
  onSessions,
  onScheduleChanges,
  onGoals,
  onProgress,
  onEndClass,
  onOtherChild,
  onManageStudents,
  now = new Date(),
}: Props) {
  const cls = useClass(classId);
  const sessions = useSessions(classId);
  const students = useStudents();
  // A failed read of the tutor's name leaves the name out; the class still shows (as CL02).
  const tutorName = useTutorName(cls.data?.tutorId).data;
  const all = students.data?.pages.flatMap((page) => page.items);
  const data = cls.data && sessions.data && all ? { cls: cls.data, sessions: sessions.data, students: all } : undefined;
  return (
    <QueryScreen title="Chi tiết lớp" onBack={onBack} query={combine([cls, sessions, students], data)} placesStaleNotice header={<ClassHeader illustration="mathStack" onBack={onBack} studentName={cls.isError ? undefined : cls.data?.studentDisplayName} />}>
      {(loaded, staleNotice) => {
        const child = loaded.students.find((student) => student.id === loaded.cls.studentId);
        return (
          <Detail
            cls={loaded.cls}
            sessions={loaded.sessions}
            now={now}
            staleNotice={staleNotice}
            onSessions={onSessions}
            onScheduleChanges={onScheduleChanges}
            onGoals={onGoals}
            onProgress={onProgress}
            onEndClass={onEndClass}
            switcher={null}
          >
            {tutorName ? <Field label="Gia sư" value={tutorName} /> : null}
            <Field label="Cho con" value={child ? childLabel(child) : loaded.cls.studentDisplayName} />
          </Detail>
        );
      }}
    </QueryScreen>
  );
}

function TutorDetail({
  classId,
  onBack,
  onSessions,
  onMaterials,
  onScheduleChanges,
  onGoals,
  onProgress,
  onEndClass,
  now = new Date(),
}: Props) {
  const cls = useClass(classId);
  const sessions = useSessions(classId);
  const data = cls.data && sessions.data ? { cls: cls.data, sessions: sessions.data } : undefined;
  return (
    <QueryScreen title="Chi tiết lớp" onBack={onBack} query={combine([cls, sessions], data)} placesStaleNotice header={<ClassHeader illustration="mathStack" onBack={onBack} studentName={cls.isError ? undefined : cls.data?.studentDisplayName} />}>
      {(loaded, staleNotice) => (
        <Detail
          cls={loaded.cls}
          sessions={loaded.sessions}
          now={now}
          staleNotice={staleNotice}
          onSessions={onSessions}
          onScheduleChanges={onScheduleChanges}
          onGoals={onGoals}
          onProgress={onProgress}
          onEndClass={onEndClass}
          tabs={<LinkButton title="Học liệu ›" align="start" onPress={() => onMaterials?.(classId)} />}
        >
          {/* OP-25 (#97): the tutor of the class sees the student's display name. */}
          <Field label="Học sinh" value={loaded.cls.studentDisplayName} />
        </Detail>
      )}
    </QueryScreen>
  );
}

const childLabel = (child: Student) => `${child.displayName}, lớp ${child.grade}`;

/** The parts both sides share; `children` are the people of the class, as each side names them. */
function Detail({
  cls,
  sessions,
  now,
  staleNotice,
  switcher,
  tabs,
  onSessions,
  onScheduleChanges,
  onGoals,
  onProgress,
  onEndClass,
  children,
}: {
  cls: Class;
  sessions: Session[];
  now: Date;
  staleNotice: ReactNode;
  switcher?: ReactNode;
  tabs?: ReactNode;
  onSessions: (classId: string) => void;
  onScheduleChanges?: (classId: string) => void;
  onGoals?: (classId: string) => void;
  onProgress?: (classId: string) => void;
  onEndClass?: (classId: string) => void;
  children: ReactNode;
}) {
  const heading = cycleHeading(sessions);
  const next = nextSession(sessions, now);
  const ended = cls.state === "ENDED";
  const cycleTotal = sessions.filter((session) => session.state !== "CANCELLED").length;
  const completed = sessions.filter((session) => session.resultState === "COMPLETED").length;
  const waiting = sessions.filter((session) => session.resultState === "AWAITING_PARENT").length;
  const feedbackSession = sessions
    .filter((session) => ["COMPLETED", "AWAITING_PARENT", "DISPUTED", "ABSENT"].includes(session.resultState ?? "") && Date.parse(session.during.start) <= now.getTime())
    .sort((a, b) => b.during.start.localeCompare(a.during.start))[0];
  const [agreementOpen, setAgreementOpen] = useState(false);
  return (
    <View style={styles.edgeToEdge}>
      <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={styles.content}>
        {switcher}
        <View style={styles.padded}>
          {staleNotice}
          <FolderTabs tabs={[{ key: "schedule", label: "Lịch học", icon: "event" }, { key: "progress", label: "Tiến độ" }]} value="progress" onChange={(key) => { if (key === "schedule") onSessions(cls.id); }}>
            {tabs ? <View style={styles.materialsRow}><Text style={styles.value}>Tiến độ học tập</Text>{tabs}</View> : <Text style={styles.value}>Tiến độ học tập</Text>}
            <View style={styles.progressRow}><ProgressRing size={76} tone="success" progress={cycleTotal ? completed / cycleTotal : 0} label={`${completed}/${cycleTotal}`} accessibilityLabel={`${completed} trên ${cycleTotal} buổi đã xác nhận`} /><View style={styles.progressCopy}><Text style={styles.confirmed}>{`${completed}/${cycleTotal} buổi đã xác nhận`}</Text><Text style={styles.caption}>{`${waiting} buổi chờ xác nhận`}</Text></View></View>
          </FolderTabs>
          {/* v2 agreement ticket (Figma 89:345, #278): the class's state and people on one paper card. */}
          {agreementOpen ? <View style={styles.people}><StatusLabel {...CLASS_LABELS[cls.state]} />{children}</View> : null}
          {ended ? (
            <Notice
              tone="info"
              message="Lớp đã kết thúc. Mọi buổi chưa diễn ra đã bị hủy; không thể đổi lịch, đổi mục tiêu hoặc tạo nội dung mới. Bản công bố đã có vẫn đọc được tối đa 90 ngày."
            />
          ) : null}
          {feedbackSession ? <ClassFeedback key={feedbackSession.id} sessionId={feedbackSession.id} ordinal={feedbackSession.ordinal} /> : <WashiNoteCard title="Nhận xét của gia sư" emptyMessage="Xem nhật ký từng buổi để đọc nhận xét gia sư đã công bố." />}
          <PaperCard><Text style={styles.value}>{`Thỏa thuận lớp Toán 8 (${sessions.length} buổi)`}</Text><Text style={styles.caption}>{`${formatVnd(cls.priceVndSession)}/buổi · ${cls.durationMinutes} phút · Quy định đổi lịch`}</Text><LinkButton title={agreementOpen ? "Thu gọn thỏa thuận" : "Xem thỏa thuận ›"} align="start" onPress={() => setAgreementOpen((value) => !value)} /></PaperCard>
          {agreementOpen ? <View style={styles.padded}>
          <Section title="Mục tiêu đã chốt">
            <Text style={styles.value}>{cls.goal}</Text>
            <LinkButton
              title={ended ? "Xem lịch sử mục tiêu ›" : "Đổi mục tiêu & lịch sử ›"}
              align="start"
              onPress={() => onGoals?.(cls.id)}
            />
          </Section>
          {/* The CL01 frame, not `PriceBlock`: Class has no price per 60 minutes, so the session price and length fixed
              at TX05 (Đính, #272 review, 29/11/2026). Never worked out on the device (BR02). */}
          <Section title="Học phí đã chốt">
            <Text style={styles.price}>{`${formatVnd(cls.priceVndSession)} / buổi ${cls.durationMinutes} phút`}</Text>
            <Text style={styles.caption}>Giữ nguyên theo thỏa thuận khi chốt, kể cả khi gia sư đổi học phí sau này.</Text>
          </Section>
          {heading ? <CycleStrip heading={heading} marks={cycleMarks(sessions, now)} caption="Chấm đặc: buổi đã chốt." /> : null}
          {next ? <Text style={styles.next}>{`Buổi tới: ${sessionWhen(next)}`}</Text> : null}
          </View> : null}
          <Button singleLine title="Xem lịch lớp" onPress={() => onSessions(cls.id)} />
          <View style={styles.actions}>
            <Button singleLine variant="secondary" title="Tiến trình học ›" onPress={() => onProgress?.(cls.id)} />
            {ended ? null : (
              <>
                <Button singleLine variant="secondary" title="Đổi, hủy và học bù" onPress={() => onScheduleChanges?.(cls.id)} />
                <LinkButton title="Kết thúc lớp" align="start" onPress={() => onEndClass?.(cls.id)} />
              </>
            )}
          </View>

        </View>
      </ScrollView>
    </View>
  );
}

/** A ruled heading and its content on a paper card (v2, Figma 89:345, #278). */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      <PaperCard style={styles.sectionCard}>{children}</PaperCard>
    </View>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  materialsRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  progressCopy: { flex: 1, gap: 6 },
  confirmed: { ...typography.bodyStrong, color: colors.success },
  // Undoes QueryScreen's padding so the switcher bar and the action bar span the screen, as on CL02.
  edgeToEdge: { flex: 1, minHeight: 0, marginHorizontal: -spacing.md },
  content: { gap: spacing.md, paddingBottom: spacing.xl * 4 },
  padded: { paddingHorizontal: spacing.md, gap: spacing.lg },
  people: { gap: spacing.sm },
  section: { gap: spacing.sm },
  sectionCard: { gap: spacing.xs },
  label: { ...typography.caption, color: colors.textMuted },
  value: { ...typography.body, color: colors.text },
  price: { ...typography.bodyStrong, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
  next: { ...typography.bodyStrong, color: colors.text },
  actions: { gap: spacing.sm },
});
