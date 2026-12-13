// CL06 Bài soạn đã công bố cho phụ huynh và gia sư (UC11; FR-29; AC-UC11-03; AC-UC10-04; INV-43, INV-46).
// Thiết kế: docs/design/ui/screens/CL06.md
import { ScrollView, StyleSheet, Text, View, type TextStyle } from "react-native";
import { combine } from "@/features/classes/api";
import { ClassChild } from "@/features/classes/components/ClassChild";
import type { Class } from "@/features/classes/labels";
import { dayMonth, vietnamDay, weekdayName, type Session } from "@/features/classes/weeks";
import type { MaterialVersion } from "@/features/materials/labels";
import { useStudents } from "@/features/students/api";
import { Button } from "@/shared/ui/Button";
import { Icon } from "@/shared/ui/Icon";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { colors, radius, spacing, typography } from "@/shared/ui/theme";
import {
  useOptionalPublication,
  usePlanningClass,
  usePlanningMaterials,
  usePlanningSessions,
  type OptionalPublication,
} from "../api";
import {
  ACTIVITY_KIND_LABELS,
  PUBLICATION_ORIGIN_LABELS,
  sumActivityMinutes,
  type Publication,
} from "../labels";

type Props = {
  classId: string;
  sessionId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  /** Parent only (`StudentSwitcher`): switches to another child's classes (`AC-UC02-01`). */
  onOtherChild?: () => void;
  /** Parent only (`StudentSwitcher`): opens PH02 student management. */
  onManageStudents?: () => void;
};

export function PublishedLessonScreen(props: Props) {
  // Separate components so a tutor never reads `listStudents` (OP-25).
  return props.role === "PARENT" ? (
    <ParentPublishedLesson {...props} />
  ) : (
    <TutorPublishedLesson {...props} />
  );
}

function headerCopy(
  cls: Pick<Class, "durationMinutes"> | undefined,
  session: Session | undefined,
  pubResult: OptionalPublication | undefined,
): { title: string; subtitle?: string } {
  if (!cls || !session || !pubResult) {
    return { title: "Bài soạn buổi học" };
  }
  const day = vietnamDay(session.during.start);
  const datePart = `${weekdayName(day)}, ${dayMonth(day)} · ${cls.durationMinutes} phút`;
  if (pubResult.kind === "published") {
    return {
      title: pubResult.publication.title,
      subtitle: `Buổi ${session.ordinal} · ${datePart}`,
    };
  }
  if (pubResult.kind === "revoked") {
    return {
      title: `Bài soạn buổi ${session.ordinal}`,
      subtitle: `Buổi ${session.ordinal} · ${datePart}`,
    };
  }
  return {
    title: `Buổi ${session.ordinal}`,
    subtitle: datePart,
  };
}

type MaterialLoadPart = { data: readonly MaterialVersion[] | undefined; isError: boolean };
type CombinePart = Parameters<typeof combine>[0][number];

function buildLessonQuery<T>(parts: CombinePart[], data: T | undefined, waitingForMaterials: boolean) {
  const base = combine(parts, data);
  return {
    ...base,
    isPending: base.isPending || waitingForMaterials,
  };
}

function isWaitingMaterials(hasCitations: boolean, materials: MaterialLoadPart) {
  return hasCitations && materials.data === undefined && !materials.isError;
}

function ParentPublishedLesson({
  classId,
  sessionId,
  onBack,
  onOtherChild,
  onManageStudents,
}: Props) {
  const clsQuery = usePlanningClass(classId);
  const sessionsQuery = usePlanningSessions(classId);
  const studentsQuery = useStudents();
  const pubQuery = useOptionalPublication(classId, sessionId);

  const hasCitations =
    pubQuery.data?.kind === "published" && pubQuery.data.publication.citations.length > 0;
  const materialsQuery = usePlanningMaterials(classId, hasCitations);

  const allStudents = studentsQuery.data?.pages.flatMap((page) => page.items);
  const waitingForMaterials = isWaitingMaterials(hasCitations, materialsQuery);
  const ready =
    clsQuery.data !== undefined &&
    sessionsQuery.data !== undefined &&
    allStudents !== undefined &&
    pubQuery.data !== undefined &&
    !waitingForMaterials;

  const combinedData = ready
    ? {
        cls: clsQuery.data!,
        sessions: sessionsQuery.data!,
        students: allStudents!,
        pubResult: pubQuery.data!,
        materials: hasCitations ? (materialsQuery.data ?? []) : [],
      }
    : undefined;

  const session = sessionsQuery.data?.find((s) => s.id === sessionId);
  const { title, subtitle } = headerCopy(clsQuery.data, session, pubQuery.data);

  return (
    <QueryScreen
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      query={buildLessonQuery([clsQuery, sessionsQuery, studentsQuery, pubQuery], combinedData, waitingForMaterials)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => {
        const child = loaded.students.find((s) => s.id === loaded.cls.studentId);
        const switcher = child ? (
          <ClassChild
            students={loaded.students}
            childId={child.id}
            onOtherChild={onOtherChild}
            onManageStudents={onManageStudents}
          />
        ) : null;

        return (
          <PublishedLessonBody
            cls={loaded.cls}
            sessions={loaded.sessions}
            sessionId={sessionId}
            pubResult={loaded.pubResult}
            materials={loaded.materials}
            switcher={switcher}
            staleNotice={staleNotice}
            onBack={onBack}
          />
        );
      }}
    </QueryScreen>
  );
}

function TutorPublishedLesson({ classId, sessionId, onBack }: Props) {
  const clsQuery = usePlanningClass(classId);
  const sessionsQuery = usePlanningSessions(classId);
  const pubQuery = useOptionalPublication(classId, sessionId);

  const hasCitations =
    pubQuery.data?.kind === "published" && pubQuery.data.publication.citations.length > 0;
  const materialsQuery = usePlanningMaterials(classId, hasCitations);

  const waitingForMaterials = isWaitingMaterials(hasCitations, materialsQuery);
  const ready =
    clsQuery.data !== undefined &&
    sessionsQuery.data !== undefined &&
    pubQuery.data !== undefined &&
    !waitingForMaterials;

  const combinedData = ready
    ? {
        cls: clsQuery.data!,
        sessions: sessionsQuery.data!,
        pubResult: pubQuery.data!,
        materials: hasCitations ? (materialsQuery.data ?? []) : [],
      }
    : undefined;

  const session = sessionsQuery.data?.find((s) => s.id === sessionId);
  const { title, subtitle } = headerCopy(clsQuery.data, session, pubQuery.data);

  return (
    <QueryScreen
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      query={buildLessonQuery([clsQuery, sessionsQuery, pubQuery], combinedData, waitingForMaterials)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => (
        <PublishedLessonBody
          cls={loaded.cls}
          sessions={loaded.sessions}
          sessionId={sessionId}
          pubResult={loaded.pubResult}
          materials={loaded.materials}
          switcher={null}
          staleNotice={staleNotice}
          onBack={onBack}
        />
      )}
    </QueryScreen>
  );
}

function PublishedLessonBody({
  cls,
  sessions,
  sessionId,
  pubResult,
  materials,
  switcher,
  staleNotice,
  onBack,
}: {
  cls: Pick<Class, "id" | "state" | "durationMinutes">;
  sessions: readonly Session[];
  sessionId: string;
  pubResult: OptionalPublication;
  materials: readonly MaterialVersion[];
  switcher: React.ReactNode;
  staleNotice: React.ReactNode;
  onBack: () => void;
}) {
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) {
    return (
      <View style={styles.edgeToEdge}>
        {switcher}
        <View style={styles.padded}>
          {staleNotice}
          <Notice
            tone="danger"
            message="Không tìm thấy buổi học này trong lớp."
            action={<Button variant="secondary" title="Quay lại" onPress={onBack} />}
          />
        </View>
      </View>
    );
  }

  if (pubResult.kind === "unpublished") {
    return (
      <ScrollView style={styles.edgeToEdge} contentContainerStyle={styles.scrollOuter}>
        {switcher}
        <View style={styles.padded}>
          {staleNotice}
          <Notice
            tone="info"
            title="Gia sư chưa công bố bài cho buổi này."
            message="Bài soạn sẽ hiện ở đây sau khi gia sư duyệt và công bố."
          />
        </View>
      </ScrollView>
    );
  }

  if (pubResult.kind === "revoked") {
    return (
      <ScrollView style={styles.edgeToEdge} contentContainerStyle={styles.scrollOuter}>
        {switcher}
        <View style={styles.padded}>
          {staleNotice}
          <Notice
            tone="warning"
            title="Bài soạn tạm ẩn"
            message="Một nguồn của bài không còn dùng được. Gia sư đang cập nhật; bài sẽ hiện lại sau khi được công bố lại."
          />
        </View>
      </ScrollView>
    );
  }

  const publication: Publication = pubResult.publication;
  const totalMinutes = sumActivityMinutes(publication.activities);
  const materialTitles = new Map(materials.map((m) => [m.id, m.title]));
  const uniqueCitedTitles: string[] = [];
  for (const citation of publication.citations) {
    const title = materialTitles.get(citation.materialVersionId) ?? "Học liệu của lớp";
    if (!uniqueCitedTitles.includes(title)) {
      uniqueCitedTitles.push(title);
    }
  }
  const sourceCaption =
    publication.citations.length === 0
      ? "Gia sư tự biên soạn"
      : `Nguồn: ${uniqueCitedTitles.join(", ")}`;
  const hasHomework = publication.homework.trim().length > 0;

  return (
    <ScrollView style={styles.edgeToEdge} contentContainerStyle={styles.scrollOuter}>
      {switcher}
      <View style={styles.padded}>
        {staleNotice}

        {cls.state === "ENDED" ? (
          <Notice
            tone="info"
            message="Lớp học đã kết thúc. Bài soạn đã công bố vẫn xem lại được trong thời hạn lưu trữ 90 ngày."
          />
        ) : null}

        <PaperCard style={styles.goalCard}>
          <Text style={styles.goalQuote}>{`“${publication.goal}”`}</Text>
          <Text style={styles.captionText}>
            {`Mục tiêu buổi · ${PUBLICATION_ORIGIN_LABELS[publication.origin]}`}
          </Text>
        </PaperCard>

        <SectionHeader title="Hoạt động" meta={`${totalMinutes} phút`} />
        <PaperCard style={styles.cardList}>
          {publication.activities.map((activity, index) => (
            <View
              key={String(activity.ordinal)}
              style={[styles.activityRow, index > 0 && styles.rowDivider]}
            >
              <View
                style={styles.ordinalBadge}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Text style={styles.ordinalText}>{activity.ordinal}</Text>
              </View>
              <View style={styles.activityBody}>
                <Text style={styles.rowTitle}>{ACTIVITY_KIND_LABELS[activity.kind]}</Text>
                <Text style={styles.bodyText}>{activity.content}</Text>
                <Text style={styles.captionText}>{sourceCaption}</Text>
              </View>
              <Text style={styles.minutesText}>{`${activity.minutes}′`}</Text>
            </View>
          ))}
        </PaperCard>

        <SectionHeader title="Bài tập về nhà" meta={hasHomework ? "1 bài" : "Chưa có"} />
        <PaperCard style={styles.cardList}>
          <View style={styles.homeworkRow}>
            <View style={styles.homeworkBadge}>
              <Icon name="description_fill" color={colors.primary} size={18} />
            </View>
            <View style={styles.activityBody}>
              <Text style={styles.bodyText}>
                {hasHomework ? publication.homework : "Buổi học này chưa giao bài tập về nhà."}
              </Text>
            </View>
          </View>
        </PaperCard>

        {publication.citations.length > 0 ? (
          <>
            <SectionHeader title="Nguồn học liệu" meta={`${publication.citations.length} trích dẫn`} />
            <PaperCard style={styles.cardList}>
              {publication.citations.map((citation, index) => {
                const title = materialTitles.get(citation.materialVersionId) ?? "Học liệu của lớp";
                return (
                  <View
                    key={`${citation.materialVersionId}:${citation.locator}:${index}`}
                    style={[styles.citationRow, index > 0 && styles.rowDivider]}
                  >
                    <Text style={styles.rowTitle}>{title}</Text>
                    <Text style={styles.captionText}>{citation.locator}</Text>
                  </View>
                );
              })}
            </PaperCard>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const minutesStyle: TextStyle = {
  ...typography.bodyStrong,
  color: colors.text,
  fontVariant: ["tabular-nums"],
};

const styles = StyleSheet.create({
  edgeToEdge: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  scrollOuter: { paddingBottom: spacing.lg },
  padded: { paddingHorizontal: spacing.md, gap: spacing.md },
  goalCard: { gap: spacing.xs },
  goalQuote: { ...typography.bodyStrong, color: colors.text },
  cardList: { gap: 0, paddingVertical: spacing.xs },
  activityRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingVertical: spacing.sm },
  homeworkRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingVertical: spacing.sm },
  citationRow: { gap: 2, paddingVertical: spacing.sm },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  ordinalBadge: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.accentSurface,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  ordinalText: { ...typography.label, color: colors.primary },
  homeworkBadge: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.accentSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  activityBody: { flex: 1, gap: 2 },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  bodyText: { ...typography.body, color: colors.text },
  captionText: { ...typography.caption, color: colors.textMuted },
  minutesText: minutesStyle,
});
