// PH10 Tiến trình học của con (UC13; TX29; FR-35, FR-38; AC-UC13-01–04; INV-70–71).
// Thiết kế: docs/design/ui/screens/PH10.md
import { formatDate, formatDateTime, formatTime } from "@tutorbridge/shared";
import { useState, type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { combine, useClass, useSessions, useTutorName } from "@/features/classes/api";
import { ClassChild } from "@/features/classes/components/ClassChild";
import type { Class } from "@/features/classes/labels";
import { dateBlock, sessionLook, vietnamDay, type Session } from "@/features/classes/weeks";
import { useStudents } from "@/features/students/api";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryBody, QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { SegmentTabs } from "@/shared/ui/SegmentTabs";
import { SessionCard } from "@/shared/ui/SessionCard";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useClassProgress } from "../api";
import { ProgressMetricCard } from "../components/ProgressMetricCard";
import {
  ARRIVED_COUNT_ROWS,
  computeProgressRange,
  PROGRESS_PERIOD_TABS,
  SESSION_RESULT_LABELS,
  type ProgressPeriod,
} from "../labels";

type Props = {
  classId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  /** Drill-down to a session's log / attendance confirmation (`AC-UC13-04`). */
  onOpenSession: (sessionId: string) => void;
  /** Parent switched child (`AC-UC02-01`). */
  onOtherChild?: () => void;
  /** Opens PH02 student management from StudentSwitcher. */
  onManageStudents?: () => void;
  /** Clock override for deterministic period calculation in tests. */
  now?: () => Date;
};

const GOAL_COLLAPSE_THRESHOLD = 180;

export function ProgressScreen(props: Props) {
  return props.role === "PARENT" ? <ParentProgress {...props} /> : <TutorProgress {...props} />;
}

function ParentProgress({
  classId,
  onBack,
  onOpenSession,
  onOtherChild,
  onManageStudents,
  now = () => new Date(),
}: Props) {
  const clsQuery = useClass(classId);
  const sessionsQuery = useSessions(classId);
  const studentsQuery = useStudents();
  const tutorName = useTutorName(clsQuery.data?.tutorId).data;
  const allStudents = studentsQuery.data?.pages.flatMap((page) => page.items);

  const baseData =
    clsQuery.data && sessionsQuery.data && allStudents
      ? { cls: clsQuery.data, sessions: sessionsQuery.data, students: allStudents }
      : undefined;

  const subtitle = tutorName
    ? `Toán 8 với ${tutorName}`
    : clsQuery.data
      ? `Toán 8 · ${clsQuery.data.studentDisplayName}`
      : undefined;

  return (
    <QueryScreen
      title="Tiến trình học"
      subtitle={subtitle}
      onBack={onBack}
      query={combine([clsQuery, sessionsQuery, studentsQuery], baseData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => {
        const child = loaded.students.find((s) => s.id === loaded.cls.studentId);
        return (
          <ProgressContent
            cls={loaded.cls}
            sessions={loaded.sessions}
            staleNotice={staleNotice}
            switcher={
              child ? (
                <ClassChild
                  students={loaded.students}
                  childId={child.id}
                  onOtherChild={onOtherChild}
                  onManageStudents={onManageStudents}
                />
              ) : null
            }
            onRefreshBase={() => {
              void clsQuery.refetch();
              void sessionsQuery.refetch();
              void studentsQuery.refetch();
            }}
            onOpenSession={onOpenSession}
            now={now}
          />
        );
      }}
    </QueryScreen>
  );
}

function TutorProgress({ classId, onBack, onOpenSession, now = () => new Date() }: Props) {
  const clsQuery = useClass(classId);
  const sessionsQuery = useSessions(classId);
  const baseData =
    clsQuery.data && sessionsQuery.data
      ? { cls: clsQuery.data, sessions: sessionsQuery.data }
      : undefined;

  const subtitle = clsQuery.data ? `Toán 8 · ${clsQuery.data.studentDisplayName}` : undefined;

  return (
    <QueryScreen
      title="Tiến trình học"
      subtitle={subtitle}
      onBack={onBack}
      query={combine([clsQuery, sessionsQuery], baseData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => (
        <ProgressContent
          cls={loaded.cls}
          sessions={loaded.sessions}
          staleNotice={staleNotice}
          onRefreshBase={() => {
            void clsQuery.refetch();
            void sessionsQuery.refetch();
          }}
          onOpenSession={onOpenSession}
          now={now}
        />
      )}
    </QueryScreen>
  );
}

function ProgressContent({
  cls,
  sessions,
  staleNotice,
  switcher,
  onRefreshBase,
  onOpenSession,
  now,
}: {
  cls: Class;
  sessions: readonly Session[];
  staleNotice: ReactNode;
  switcher?: ReactNode;
  onRefreshBase: () => void;
  onOpenSession: (sessionId: string) => void;
  now: () => Date;
}) {
  const [period, setPeriod] = useState<ProgressPeriod>("28d");
  const [anchorNow, setAnchorNow] = useState(() => now());
  const [goalExpanded, setGoalExpanded] = useState(false);

  const range = computeProgressRange(period, sessions, anchorNow);
  const progressQuery = useClassProgress({
    studentId: cls.studentId,
    classId: cls.id,
    from: range.from,
    to: range.to,
    asOf: range.asOf,
    enabled: true,
  });

  const sessionsById = new Map(sessions.map((s) => [s.id, s]));
  const totalSessions = sessions.length;
  const longGoal = cls.goal.length > GOAL_COLLAPSE_THRESHOLD;

  return (
    <ScrollView
      style={styles.edgeToEdge}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={progressQuery.isRefetching}
          onRefresh={() => {
            setAnchorNow(now());
            onRefreshBase();
            void progressQuery.refetch();
          }}
        />
      }
    >
      {switcher}
      <View style={styles.padded}>
        {staleNotice}
        <SegmentTabs
          label="Chọn kỳ theo dõi"
          tabs={PROGRESS_PERIOD_TABS}
          selectedKey={period}
          onSelect={(next) => {
            setAnchorNow(now());
            setPeriod(next);
          }}
        />

        <QueryBody query={progressQuery}>
          {(progress) => {
            const counts = progress.arrivedSessionCounts;
            const totalArrived =
              counts.completed +
              counts.absent +
              counts.cancelled +
              counts.awaitingTutor +
              counts.awaitingParent +
              counts.disputed;

            return (
              <View style={styles.body}>
                <Text style={styles.periodMeta}>
                  {`Kỳ từ ${formatDate(progress.from)} đến ${formatDate(progress.to)} · Cập nhật đến ${formatDateTime(progress.asOf)} · Phiên bản định nghĩa ${progress.definitionVersion}`}
                </Text>

                {/* INV-71: Factual data notice must always be rendered verbatim. */}
                <Notice tone="info" message={progress.notice} />

                {progress.dataCompleteness === "PARTIAL" ? (
                  <Notice
                    tone="warning"
                    message="Một phần dữ kiện trong kỳ đang chờ đồng bộ hoặc chưa đầy đủ. Các số liệu dưới đây chỉ phản ánh dữ liệu hiện có."
                  />
                ) : progress.dataCompleteness === "NO_DATA" ? (
                  <Notice tone="info" message="Chưa có dữ liệu buổi học trong kỳ đã chọn." />
                ) : null}

                <ProgressMetricCard
                  updateRatio={progress.updateRatio}
                  notYetDueSessions={progress.notYetDueSessions}
                />

                <SectionHeader title="Chi tiết buổi đã đến hạn" meta={`${totalArrived} buổi`} />
                <PaperCard style={styles.countsCard}>
                  {ARRIVED_COUNT_ROWS.map((row, index) => (
                    <View key={row.key} style={[styles.countRow, index > 0 && styles.divided]}>
                      <View style={styles.countLeft}>
                        <StatusLabel label={row.badge} tone={row.tone} icon={row.icon} />
                        <Text style={styles.countLabel}>{row.label}</Text>
                      </View>
                      <Text
                        accessibilityLabel={`${row.label}: ${counts[row.key]}`}
                        style={styles.countValue}
                      >
                        {counts[row.key]}
                      </Text>
                    </View>
                  ))}
                </PaperCard>

                <SectionHeader title="Mục tiêu lớp đang hiệu lực" />
                <PaperCard style={styles.card}>
                  <Text
                    numberOfLines={longGoal && !goalExpanded ? 4 : undefined}
                    style={styles.goalText}
                  >
                    {cls.goal}
                  </Text>
                  {longGoal ? (
                    <LinkButton
                      title={goalExpanded ? "Thu gọn" : "Xem thêm ›"}
                      align="start"
                      onPress={() => setGoalExpanded((prev) => !prev)}
                    />
                  ) : null}
                </PaperCard>

                <SectionHeader
                  title="Bản ghi buổi học trong kỳ"
                  meta={`${progress.sourceSessionIds.length} buổi`}
                />
                {progress.sourceSessionIds.length === 0 ? (
                  <Notice tone="info" message="Chưa có buổi học nào phát sinh trong kỳ này." />
                ) : (
                  <View style={styles.list}>
                    {progress.sourceSessionIds.map((sessionId) => {
                      const session = sessionsById.get(sessionId);
                      if (!session) {
                        return (
                          <PaperCard key={sessionId} style={styles.card}>
                            <Text style={styles.countLabel}>{`Buổi #${sessionId.slice(0, 8)}`}</Text>
                            <LinkButton
                              title="Mở chi tiết ›"
                              align="start"
                              onPress={() => onOpenSession(sessionId)}
                            />
                          </PaperCard>
                        );
                      }
                      const resultLabel = session.resultState
                        ? SESSION_RESULT_LABELS[session.resultState]
                        : undefined;
                      const detailParts = [
                        `Buổi ${session.ordinal} trên ${totalSessions}`,
                        `${cls.durationMinutes} phút`,
                        ...(resultLabel ? [resultLabel] : []),
                        "Mở chi tiết ›",
                      ];
                      return (
                        <SessionCard
                          key={session.id}
                          variant={sessionLook(session, anchorNow)}
                          date={dateBlock(vietnamDay(session.during.start))}
                          time={`${formatTime(session.during.start)}–${formatTime(session.during.end)}`}
                          detail={detailParts.join(" · ")}
                          onPress={() => onOpenSession(session.id)}
                        />
                      );
                    })}
                  </View>
                )}
              </View>
            );
          }}
        </QueryBody>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  edgeToEdge: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  scrollContent: { gap: spacing.md, paddingBottom: spacing.lg },
  padded: { paddingHorizontal: spacing.md, gap: spacing.md },
  body: { gap: spacing.md },
  periodMeta: { ...typography.caption, color: colors.textMuted },
  countsCard: { gap: spacing.sm },
  countRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    paddingTop: spacing.sm,
  },
  countLeft: { flex: 1, flexShrink: 1, gap: spacing.xs },
  countLabel: { ...typography.body, color: colors.text },
  countValue: { ...typography.heading, color: colors.text, fontVariant: ["tabular-nums"] },
  card: { gap: spacing.xs },
  goalText: { ...typography.body, color: colors.text },
  list: { gap: spacing.sm },
});
