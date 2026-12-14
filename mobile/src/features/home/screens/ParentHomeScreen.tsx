// PH01 Trang chủ phụ huynh (UC02, FR-03). Thiết kế v2: docs/design/ui/v2/screens.md (node 88:28, FK-16)
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useActiveClassCounts, useAllClasses } from "@/features/classes/api";
import { upcoming } from "@/features/classes/components/UpcomingSessions";
import { HomeNeeds } from "@/features/needs/components/HomeNeeds";
import { useNeeds } from "@/features/needs/api";
import { useParentOffers } from "@/features/offers/api";
import { remainingHours } from "@/features/offers/status";
import { useStudents } from "@/features/students/api";
import { studentChoices, useSelectedStudent } from "@/features/students/selection";
import { BentoStat } from "@/shared/ui/BentoStat";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import { isLostAccess, QueryScreen } from "@/shared/ui/QueryScreen";
import { StudentSwitcher } from "@/shared/ui/StudentSwitcher";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { HomeInboxSection } from "../components/HomeInboxSection";
import { HomeUpcomingSection } from "../components/HomeUpcomingSection";
import { PaperSheet } from "../components/v2Primitives";
import { formatEditorialDate, formatRemainingRing, formatRemainingTitle, formatUpcomingTag } from "../format";

type Props = {
  onAddStudent: () => void;
  onManageStudents: () => void;
  /** PH04 for a new need of the child being viewed (PH01 "Con chưa có nhu cầu"). */
  onCreateNeed: () => void;
  /** PH04 for the child's draft (PH01 "Nhu cầu nháp", "Tiếp tục nhập"). */
  onContinueNeed: (needId: string) => void;
  /** COM01, from "Xem tất cả thông báo" / InboxRow in "CẬP NHẬT MỚI NHẤT". */
  onNotifications: () => void;
  /** CL02 of a class, from "BUỔI HỌC SẮP TỚI". */
  onClassSessions: (classId: string) => void;
  /** PH09's offer screen, from a waiting offer. */
  onOpenOffer: (offerId: string) => void;
  /** For tests; countdowns and greeting date read device time otherwise. */
  now?: Date;
};

type StudentItem = { id: string; displayName: string; grade: number };

export function ParentHomeScreen({
  onAddStudent,
  onManageStudents,
  onNotifications,
  onClassSessions,
  onOpenOffer,
  now = new Date(),
  onCreateNeed,
  onContinueNeed,
}: Props) {
  const students = useStudents();
  const items = students.data?.pages.flatMap((page) => page.items) ?? [];
  const hasStudents = !students.isPending && !isLostAccess(students.error) && items.length > 0;

  return (
    <QueryScreen
      title="Tổng quan học tập"
      query={students}
      padded={false}
      placesStaleNotice
      header={
        hasStudents ? (
          <></>
        ) : (
          <BrandHeader
            variant="editorial"
            titleSize={24}
            eyebrow={`${formatEditorialDate(now)} · Tài khoản Phụ huynh`}
            title="Tổng quan học tập"
          />
        )
      }
    >
      {(data, staleNotice) => (
        <Home
          items={data.pages.flatMap((page) => page.items)}
          staleNotice={staleNotice}
          onAddStudent={onAddStudent}
          onManageStudents={onManageStudents}
          onCreateNeed={onCreateNeed}
          onContinueNeed={onContinueNeed}
          onClassSessions={onClassSessions}
          onOpenOffer={onOpenOffer}
          onNotifications={onNotifications}
          now={now}
        />
      )}
    </QueryScreen>
  );
}

function Home({
  items,
  staleNotice,
  onAddStudent,
  onManageStudents,
  onCreateNeed,
  onContinueNeed,
  onClassSessions,
  onOpenOffer,
  onNotifications,
  now,
}: Omit<Props, "now"> & { items: StudentItem[]; staleNotice: ReactNode; now: Date }) {
  const { selected, select } = useSelectedStudent(items);

  if (!selected) {
    return (
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
        {staleNotice}
        <PaperSheet style={styles.welcomeCard}>
          <Text accessibilityRole="header" style={styles.greeting}>
            Chào bạn
          </Text>
          <Notice
            tone="info"
            message="Tạo hồ sơ cho con trước. Mọi việc tìm gia sư, lịch và lớp đều gắn với một con."
          />
          <Button title="Thêm hồ sơ con" trailingChevron fullWidth onPress={onAddStudent} />
        </PaperSheet>
      </ScrollView>
    );
  }

  return (
    <ChildHome
      items={items}
      selected={selected}
      select={select}
      staleNotice={staleNotice}
      onAddStudent={onAddStudent}
      onManageStudents={onManageStudents}
      onCreateNeed={onCreateNeed}
      onContinueNeed={onContinueNeed}
      onClassSessions={onClassSessions}
      onOpenOffer={onOpenOffer}
      onNotifications={onNotifications}
      now={now}
    />
  );
}

function ChildHome({
  items,
  selected,
  select,
  staleNotice,
  onAddStudent,
  onManageStudents,
  onCreateNeed,
  onContinueNeed,
  onClassSessions,
  onOpenOffer,
  onNotifications,
  now,
}: Pick<
  Props,
  "onAddStudent" | "onManageStudents" | "onCreateNeed" | "onContinueNeed" | "onClassSessions" | "onOpenOffer" | "onNotifications"
> & {
  items: StudentItem[];
  selected: StudentItem;
  select: (studentId: string) => void;
  staleNotice: ReactNode;
  now: Date;
}) {
  const counts = useActiveClassCounts(items.map((student) => student.id));
  const classes = useAllClasses(selected.id);
  const needs = useNeeds(selected.id);
  const offersRead = useParentOffers();
  const choices = studentChoices(items, counts);

  const classItems = classes.data && !classes.isError ? classes.data.items : [];
  const upcomingRows = upcoming(classItems);
  const nearest = upcomingRows[0];
  const activeClasses = classItems.filter((item) => item.class.state === "ACTIVE");

  const loadedNeeds = needs.data && !needs.isError ? needs.data.pages.flatMap((page) => page.items) : [];
  const needIds = new Set(loadedNeeds.map((need) => need.id));
  const allOffers = offersRead.isError ? [] : (offersRead.offers ?? []);
  const waitingOffers = allOffers
    .filter((offer) => offer.state === "PENDING" && needIds.has(offer.needId))
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  const draftNeed = loadedNeeds.find((need) => need.status === "DRAFT");

  const headerTags: { label: string; tone: "success" | "accent" }[] = [];
  if (nearest) {
    headerTags.push({
      label: formatUpcomingTag(nearest.nextSession.during.start, now),
      tone: "success",
    });
  }
  if (waitingOffers.length > 0) {
    headerTags.push({
      label: `${waitingOffers.length} đề nghị chờ`,
      tone: "accent",
    });
  }

  const showBento = classes.data !== undefined && !classes.isError;
  const openLeftStat = () => {
    const targetClassId = nearest?.class.id ?? activeClasses[0]?.class.id;
    if (targetClassId) {
      onClassSessions(targetClassId);
    } else if (draftNeed) {
      onContinueNeed(draftNeed.id);
    } else if (loadedNeeds.length === 0) {
      onCreateNeed();
    }
  };
  const openRightStat = () => {
    if (waitingOffers[0]) {
      onOpenOffer(waitingOffers[0].id);
    } else if (draftNeed) {
      onContinueNeed(draftNeed.id);
    } else if (loadedNeeds.length === 0) {
      onCreateNeed();
    }
  };

  return (
    <View style={styles.root}>
      <BrandHeader
        variant="editorial"
        titleSize={24}
        right={
          <StudentSwitcher
            variant="chip"
            choices={choices}
            selectedId={selected.id}
            onSelect={select}
            onManage={onManageStudents}
            onAddStudent={onAddStudent}
          />
        }
        eyebrow={`${formatEditorialDate(now)} · Chào phụ huynh ${selected.displayName}`}
        title="Tổng quan học tập"
        tags={headerTags}
      />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
        {staleNotice}
        <HomeUpcomingSection key={`upcoming-${selected.id}`} childName={selected.displayName} query={classes} onSessions={onClassSessions} />
        {showBento ? (
          <BentoStat
            items={[
              {
                ring: {
                  size: 42,
                  progress: activeClasses.length > 0 ? 1 : 0,
                  label: String(activeClasses.length).padStart(2, "0"),
                  tone: "success",
                  accessibilityLabel: `Có ${activeClasses.length} lớp đang học`,
                },
                label: "Lớp đang học",
                value: activeClasses.length > 0 ? `${activeClasses.length} lớp hoạt động` : "Chưa có lớp",
                caption: nearest
                  ? `Buổi ${nearest.nextSession.ordinal} · ${selected.displayName}`
                  : `Toán 8 · ${selected.displayName}`,
              },
              {
                ring: {
                  size: 42,
                  progress: waitingOffers[0] ? remainingHours(waitingOffers[0].expiresAt, now) / 48 : 0,
                  label: waitingOffers[0] ? formatRemainingRing(waitingOffers[0].expiresAt, now) : String(waitingOffers.length).padStart(2, "0"),
                  tone: "accent",
                  accessibilityLabel: `Có ${waitingOffers.length} đề nghị chờ`,
                },
                label: "Đề nghị chờ",
                value: waitingOffers[0]
                  ? formatRemainingTitle(waitingOffers[0].expiresAt, now)
                  : draftNeed
                    ? "1 bản nháp"
                    : "0 đề nghị",
                valueTone: waitingOffers.length > 0 || draftNeed ? "accent" : "default",
                caption:
                  waitingOffers.length > 0
                    ? "Chưa giữ chỗ →"
                    : draftNeed
                      ? "Tiếp tục nhập →"
                      : loadedNeeds.length === 0
                        ? "Tạo nhu cầu →"
                        : "Không có chờ",
                captionTone: waitingOffers.length > 0 || draftNeed || loadedNeeds.length === 0 ? "accent" : "default",
              },
            ]}
            onPressItem={(index) => (index === 0 ? openLeftStat() : openRightStat())}
          />
        ) : null}
        <HomeNeeds
          key={`needs-${selected.id}`}
          student={selected}
          onCreateNeed={onCreateNeed}
          onContinueNeed={onContinueNeed}
          onOpenOffer={onOpenOffer}
          now={now}
        />
        <HomeInboxSection role="PARENT" onNotifications={onNotifications} now={now} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { paddingTop: 10, paddingHorizontal: spacing.md, paddingBottom: 16, gap: spacing.section },
  welcomeCard: { padding: 16, gap: 12 },
  greeting: { ...typography.heading, color: colors.text },
});
