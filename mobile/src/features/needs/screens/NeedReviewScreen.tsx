// PH05 Xem lại và xác nhận nhu cầu (UC04, FR-04, AC-UC04-01, CR-017). Thiết kế: docs/design/ui/screens/PH05.md
import { formatDate, formatVnd } from "@tutorbridge/shared";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useStudentCalendar } from "@/features/calendar/api";
import { addDays, calendarFreeWeek, readWeek, vietnamDate } from "@/features/calendar/weekly";
import { useStudents } from "@/features/students/api";
import {
  labelForCurriculum,
  labelForLearningGoal,
  labelForTeachingStyle,
  type TeachingMode,
} from "@/shared/cr017Labels";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { CycleStrip } from "@/shared/ui/CycleStrip";
import { DayChipRow } from "@/shared/ui/DayChipRow";
import { Icon } from "@/shared/ui/Icon";
import { Notice } from "@/shared/ui/Notice";
import { QueryBody, QueryScreen, type QueryState } from "@/shared/ui/QueryScreen";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StepProgressHeader } from "@/shared/ui/StepProgressHeader";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { StudentPill } from "@/shared/ui/StudentSwitcher";
import { TicketCard } from "@/shared/ui/TicketCard";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useConfirmNeed, useNeed, type NeedRevision } from "../api";
import { useAdminDivisionNames } from "../divisions";
import { FREE_TIME, hasFreeTime } from "../freeTime";
import { cycleText, weekText } from "../review";
import { missingFields } from "../summary";

type Child = { id: string; displayName: string; grade: number };
type Props = {
  needId: string;
  onBack: () => void;
  /** "Sửa": PH04 for this need. Editing a confirmed need makes a new draft (UC04). */
  onEdit: (needId: string) => void;
  /** "Tìm gia sư": PH06 for this need (#71). */
  onFindTutors: (needId: string) => void;
  /** The clock, so a test can fix "today": the child's weekly pattern is read from today on. */
  now?: () => Date;
};

function ticketModeLabel(mode: TeachingMode | undefined): string {
  switch (mode) {
    case "IN_PERSON":
      return "Học trực tiếp";
    case "BOTH":
      return "Học trực tuyến hoặc trực tiếp";
    default:
      return "Học trực tuyến";
  }
}

/**
 * Shows the need as the server holds it, never a copy on the device (AC-UC04-01), and confirms exactly that
 * version: the If-Match is the ETag of what is on screen. A stale ETag (412) is reloaded, never merged (INV-23).
 */
export function NeedReviewScreen({ needId, onBack, onEdit, onFindTutors, now = () => new Date() }: Props) {
  const need = useNeed(needId);
  const students = useStudents();
  const errors = [need.error, students.error].filter((error) => error !== null);
  const query: QueryState<{ need: NeedRevision; students: Child[] }> = {
    isPending: errors.length === 0 && (need.isPending || students.isPending),
    isError: errors.length > 0,
    error: errors[0] ?? null,
    data: need.data && students.data ? { need: need.data, students: students.data.pages.flatMap((page) => page.items) } : undefined,
    refetch: () => Promise.all([need.refetch(), students.refetch()]),
  };
  return (
    <QueryScreen title="Xem lại nhu cầu" header={<StepProgressHeader title="Xem lại nhu cầu" stepLabel="Bước 2/2 · Kiểm tra & xác nhận" current={2} total={2} onBack={onBack} right={need.data && students.data ? <StudentPill name={students.data.pages.flatMap((page) => page.items).find((child) => child.id === need.data?.data.studentId)?.displayName ?? "Học sinh"} /> : undefined} />} query={query}>
      {(loaded) => (
        <Review
          key={loaded.need.data.id}
          revision={loaded.need}
          child={loaded.students.find((child) => child.id === loaded.need.data.studentId) ?? null}
          onReload={async () => {
            await need.refetch();
          }}
          onEdit={onEdit}
          onFindTutors={onFindTutors}
          now={now}
        />
      )}
    </QueryScreen>
  );
}

function Review({
  revision,
  child,
  onReload,
  onEdit,
  onFindTutors,
  now,
}: {
  revision: NeedRevision;
  /** A child past the first page of 50 is not in the list: the row then shows no name. */
  child: Child | null;
  onReload: () => Promise<void>;
  onEdit: (needId: string) => void;
  onFindTutors: (needId: string) => void;
  now: () => Date;
}) {
  const calendar = useStudentCalendar(revision.data.studentId);
  const confirm = useConfirmNeed();
  // The version the sheet asks about, fixed when it opens: a refetch behind the sheet must not change what
  // is confirmed. If the server holds a newer one by then, the If-Match fails with 412 (AC-UC04-01, INV-23).
  const [asking, setAsking] = useState<{ needId: string; etag: string } | null>(null);
  const need = revision.data;
  const draft = need.draft;
  const mode = draft.teachingMode ?? "ONLINE";
  const hasLocation = mode === "IN_PERSON" || mode === "BOTH";
  const wardLookup = useAdminDivisionNames(hasLocation ? [draft.wardCode] : []);

  const stale = confirm.state === "failed" && confirm.error?.kind === "stale";
  const busy = confirm.state === "sending";
  const opened = useRef(false);
  useEffect(() => {
    if (confirm.state === "confirmed" && confirm.result && !opened.current) {
      opened.current = true;
      onFindTutors(confirm.result.data.id);
    }
  }, [confirm.state, confirm.result, onFindTutors]);

  const reload = async () => {
    await onReload();
    confirm.reset();
  };
  const send = () => {
    if (asking) {
      setAsking(null);
      void confirm.submit(asking);
    }
  };

  const wardName = draft.wardCode
    ? wardLookup.names[draft.wardCode] ?? `Mã đơn vị ${draft.wardCode}`
    : "Chưa chọn xã/phường";

  const childPrefLines: string[] = [];
  if (draft.learningGoals && draft.learningGoals.length > 0) {
    childPrefLines.push(`Mục tiêu: ${draft.learningGoals.map(labelForLearningGoal).join(" · ")}`);
  }
  if (draft.curriculum) {
    childPrefLines.push(`Bộ sách: ${labelForCurriculum(draft.curriculum)}`);
  }
  if (draft.teachingStyles && draft.teachingStyles.length > 0) {
    childPrefLines.push(`Cách dạy: ${draft.teachingStyles.map(labelForTeachingStyle).join(" · ")}`);
  }

  const extraParts: string[] = [];
  if (draft.tutorGenderRequired === "FEMALE") extraParts.push("Chỉ gia sư nữ");
  if (draft.tutorGenderRequired === "MALE") extraParts.push("Chỉ gia sư nam");
  if (draft.criminalRecordRequired) extraParts.push("Cần lý lịch tư pháp đã xác minh");
  const extraText =
    extraParts.length > 0
      ? extraParts.join(" · ")
      : "Không lọc theo giới tính gia sư · Không yêu cầu lý lịch tư pháp";

  return (
    <QueryBody query={calendar}>
      {(stored) => {
        const windows = stored?.data.windows ?? [];
        const startDate = draft.cycleStartDate ?? vietnamDate(now());
        const week = { ...readWeek(windows, startDate), available: calendarFreeWeek(windows, startDate) };
        const missing = [...missingFields(draft), ...(hasFreeTime(windows) ? [] : [FREE_TIME])];
        const complete = missing.length === 0;
        return (
          <View style={styles.fill}>
            <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={styles.content}>
              {stale ? (
                <Notice
                  tone="warning"
                  message="Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại."
                  action={<Button variant="secondary" title="Tải lại" onPress={() => void reload()} />}
                />
              ) : null}
              {need.status === "CONFIRMED" && confirm.state === "confirmed" ? (
                <Notice tone="success" message="Đã xác nhận nhu cầu. Bạn có thể tìm gia sư từ bản này." />
              ) : null}
              {need.status === "DRAFT" && !complete ? (
                <Notice
                  tone="warning"
                  message={`Đã lưu nháp. Cần thêm: ${missing.join(", ")}. Chưa thể tìm gia sư từ bản nháp.`}
                />
              ) : null}
              {/* v2 ConfirmationTicket (Figma 151:1099, #278; CR-017 241:791): the saved version on one paper card. */}
              <TicketCard tone="info" stub={<>
                <View style={styles.chips}>
                  <StatusLabel label={`${need.status === "CONFIRMED" ? "Đã xác nhận" : "Bản đang lưu"}${child ? ` · ${child.displayName}` : ""}`} tone="success" icon="check_circle" />
                  {child ? <Text style={styles.grade}>{`Lớp ${child.grade}`}</Text> : null}
                </View>
                <Text accessibilityRole="header" style={styles.ticketTitle}>{`Toán 8, đại số · ${ticketModeLabel(draft.teachingMode)}`}</Text>
                <View style={styles.goal}><Row label="Mục tiêu học kèm" value={draft.goal ?? ""} last /></View>
                {hasLocation ? (
                  <View style={styles.goal}>
                    <Row label="Nơi học" value={`${wardName} · Chỉ cấp xã/phường, chưa cần số nhà`} last />
                  </View>
                ) : null}
                {childPrefLines.length > 0 ? (
                  <View style={styles.goal}>
                    <View style={[styles.row, styles.lastRow]}>
                      <Text style={styles.label}>Con cần</Text>
                      {childPrefLines.map((line) => (
                        <Text key={line} style={styles.value}>{line}</Text>
                      ))}
                    </View>
                  </View>
                ) : null}
                <View style={styles.goal}>
                  <Row label="Điều kiện thêm" value={extraText} last />
                </View>
                <View style={styles.specs}>
                  <View style={styles.spec}><Row label="Nhịp học" value={draft.frequencyPer7Days ? `${draft.frequencyPer7Days} buổi/tuần` : "Chưa chọn"} last /></View>
                  <View style={styles.spec}><Row label="Thời lượng" value={draft.durationMinutes ? `${draft.durationMinutes} phút` : "Chưa chọn"} last /></View>
                  <View style={styles.spec}><Row label="Trần / buổi" value={draft.budgetVndSession ? `${draft.budgetVndSession.toLocaleString("vi-VN")} ₫` : "Chưa nhập"} last /></View>
                </View>
                <DayChipRow
                  size="xs"
                  days={(["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const).map((key, day) => ({
                    key,
                    state: week.available[day].length ? "selected" : "idle",
                  }))}
                />
                <Text style={styles.label}>Giờ con rảnh</Text>
                <View style={styles.chips}>{week.available.flatMap((slots, day) => slots.map((slot) => <Text key={`${day}-${slot.start}-${slot.end}`} style={styles.timeChip}>{`${["T2", "T3", "T4", "T5", "T6", "T7", "CN"][day]} · ${slot.start}–${slot.end}`}</Text>))}{!week.available.some((slots) => slots.length) ? <Text style={styles.value}>Chưa có giờ rảnh</Text> : null}</View>
                <Row label="Giờ ưu tiên" value={weekText(week.preferred)} last />
              </>} body={draft.frequencyPer7Days && draft.cycleStartDate ? (
                <><Text style={styles.cycleChip}>{`${formatDate(draft.cycleStartDate)} – ${formatDate(addDays(draft.cycleStartDate, 27))}`}</Text><CycleStrip
                  heading={cycleText({ frequencyPer7Days: draft.frequencyPer7Days, cycleStartDate: draft.cycleStartDate })}
                  perWeek={draft.frequencyPer7Days}
                  caption="Vòng nét đứt: số buổi cần mỗi tuần. Giờ cụ thể có khi gửi đề nghị cho gia sư."
                /></>
              ) : <Text style={styles.body}>Chưa đủ dữ liệu chu kỳ.</Text>} />
              <View style={styles.trust}><Icon name="verified_fill" size={14} color={colors.successStrong} /><Text style={[styles.label, { flex: 1 }]}>Chưa phát sinh chi phí · Chỉ chốt lớp khi hai bên đồng ý.</Text></View>
            </ScrollView>
            {need.status === "CLOSED" ? null : (
              <StickyActionBar
                flat
                summary={draft.frequencyPer7Days && draft.budgetVndSession ? { left: `Tổng tối đa chu kỳ ${draft.frequencyPer7Days * 4} buổi`, right: `≤ ${formatVnd(draft.frequencyPer7Days * 4 * draft.budgetVndSession)}` } : undefined}
                primary={need.status === "CONFIRMED" ? { title: "Xác nhận & Tìm gia sư", onPress: () => onFindTutors(need.id) } : { title: "Xác nhận & Tìm gia sư", busy, disabled: !complete || stale || confirm.state === "unknown", onPress: () => setAsking({ needId: need.id, etag: revision.etag }) }}
                secondary={{ title: "Sửa lại", disabled: busy || confirm.state === "unknown", onPress: () => onEdit(need.id) }}
              >
                {stale || confirm.state === "confirmed" ? null : <CommandStatus command={confirm} confirmedMessage="" />}
              </StickyActionBar>
            )}
            <ConfirmSheet
              visible={asking !== null}
              title="Xác nhận nhu cầu này?"
              message="Gợi ý gia sư và đề nghị sẽ dùng đúng bản này. Sau khi xác nhận, muốn sửa sẽ tạo bản nháp mới; kết quả cũ được giữ để đối chiếu."
              confirmTitle="Xác nhận nhu cầu"
              onConfirm={send}
              onCancel={() => setAsking(null)}
            />
          </View>
        );
      }}
    </QueryBody>
  );
}

/** One line of the review: a small label over its value, as the approved frame lists them. */
function Row({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.lastRow]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  trust: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  grade: { ...typography.label, color: colors.textMuted, backgroundColor: colors.field, borderRadius: 7, padding: spacing.xs },
  timeChip: { ...typography.caption, color: colors.successStrong, backgroundColor: colors.successSoft, borderRadius: 7, padding: spacing.sm },
  cycleChip: { ...typography.label, color: colors.primary },
  fill: { flex: 1, minHeight: 0 },
  content: { gap: spacing.lg, paddingBottom: spacing.lg },
  body: { ...typography.body, color: colors.textMuted },
  ticketTitle: { ...typography.appBarTitle, color: colors.text, marginVertical: spacing.sm },
  goal: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.infoBorder, borderRadius: 10, paddingHorizontal: 11, marginBottom: spacing.xs },
  specs: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderWidth: 1, borderColor: colors.infoBorder, borderRadius: 12, backgroundColor: colors.card, paddingHorizontal: spacing.sm, marginBottom: spacing.sm },
  spec: { flexGrow: 1, flexBasis: 75 },
  row: { gap: spacing.xs, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  lastRow: { borderBottomWidth: 0 },
  label: { ...typography.caption, color: colors.textMuted },
  value: { ...typography.body, color: colors.text },
});
