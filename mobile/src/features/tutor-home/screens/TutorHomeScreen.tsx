// GS01 Trang chủ gia sư (UC03, UC07; FR-05). Thiết kế: docs/design/ui/screens/GS01.md, v2 (Đính, 17/11/2026).
// TB-14b: hồ sơ, xác minh, lịch rảnh. #14: buổi sắp tới, đề nghị đang chờ trong "Việc cần làm" và "Thông báo
// mới" (Đính, 01/12/2026); thanh tab ở #205.
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/shared/ui/Icon";
import { LinkButton } from "@/shared/ui/LinkButton";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { colors, radius, spacing, typography } from "@/shared/ui/theme";
import { useAllClasses } from "@/features/classes/api";
import { UpcomingSessions } from "@/features/classes/components/UpcomingSessions";
import { HomeNotifications } from "@/features/notifications/components/HomeNotifications";
import { useReceivedOffers } from "@/features/offers/api";
import { useTutorHome } from "../api";
import { AssignedClasses } from "../components/AssignedClasses";
import { NoTaskCard, OfferTaskCard, TaskCard } from "../components/TaskCard";
import { deriveTutorHome, hasOpenAvailability, type TaskTarget, type Visibility } from "../derive";

type Props = {
  onOpen: (target: TaskTarget) => void;
  /** COM01, from "Xem tất cả thông báo" of "Thông báo mới" (#14 Q2). */
  onNotifications: () => void;
  /** CL02 of a class, from "Buổi sắp tới" (Đính, #14 Q1, 01/12/2026). */
  onClassSessions: (classId: string) => void;
  /** CL01 of a class, from "Lớp đang phụ trách" (#205). */
  onOpenClass?: (classId: string) => void;
  /** GS05 for a received offer, from "Việc cần làm" (#14 Q2). */
  onOpenOffer: (offerId: string) => void;
  /** For tests; the screen uses the device clock otherwise. */
  now?: () => Date;
};

export function TutorHomeScreen({
  onOpen,
  onNotifications,
  onClassSessions,
  onOpenClass,
  onOpenOffer,
  now = () => new Date(),
}: Props) {
  const home = useTutorHome();
  // Its own read: a failure shows in the block only, the rest of the home stays.
  const classes = useAllClasses(null);
  // Offers waiting for the tutor, soonest deadline first. A read that fails, even after an earlier one loaded,
  // leaves them out (Đính, #14 review; INV-06 after a 403); GS05 shows the errors.
  const offersRead = useReceivedOffers();
  const received = offersRead.isError ? undefined : offersRead.offers;
  const waiting = (received ?? []).filter((offer) => offer.state === "PENDING").sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  return (
    <QueryScreen
      title="Tổng quan"
      query={home}
      // The tab bar (#205) replaces the temporary buttons to GS05, COM01 and AUTH06.
    >
      {(data) => {
        const { tasks, visibility, visibilityFirst } = deriveTutorHome(data, now());
        const listing = (
          <Listing
            visibility={visibility}
            showCalendarLink={hasOpenAvailability(data.calendar, now())}
            onOpenCalendar={() => onOpen("calendar")}
          />
        );
        return (
          <ScrollView contentContainerStyle={styles.content}>
            {/* No API returns the tutor's own name yet (TB-14 Q2), so the greeting is the one PH01 uses. */}
            <Text style={styles.greeting}>Chào bạn</Text>
            {visibilityFirst ? listing : null}
            {tasks.length > 0 || waiting.length > 0 || received !== undefined ? (
              <View style={styles.section}>
                {/* v2 ruled section heading (Figma 90:580, #278). */}
                <SectionHeader title="Việc cần làm" />
                {/* Frame "Dữ liệu xấu nhất": the offers first, then the steps. */}
                {waiting.map((offer) => (
                  <OfferTaskCard key={offer.id} offer={offer} now={now()} onOpen={onOpenOffer} />
                ))}
                {tasks.map((task) => (
                  <TaskCard key={`${task.kind}-${task.title}`} task={task} onOpen={onOpen} />
                ))}
                {/* Frame "Chưa có lớp", once the offers are known to hold none. */}
                {tasks.length === 0 && waiting.length === 0 ? <NoTaskCard /> : null}
              </View>
            ) : null}
            {/* Figma 23:618: after "Việc cần làm", before "Hồ sơ khi phụ huynh tìm". */}
            <UpcomingSessions role="TUTOR" query={classes} onSessions={onClassSessions} />
            <AssignedClasses query={classes} onOpenClass={onOpenClass} />
            {/* No GS01 frame draws it; placed as on PH01, after the sessions (Đính, #14 Q2). */}
            <HomeNotifications role="TUTOR" onNotifications={onNotifications} />
            {visibilityFirst ? null : listing}
          </ScrollView>
        );
      }}
    </QueryScreen>
  );
}

/** Block "Hồ sơ khi phụ huynh tìm": always says why parents cannot find the tutor yet (GS01, Phải thấy). */
function Listing({
  visibility,
  showCalendarLink,
  onOpenCalendar,
}: {
  visibility: Visibility;
  showCalendarLink: boolean;
  onOpenCalendar: () => void;
}) {
  return (
    <View style={styles.section}>
      <SectionHeader title="Hồ sơ khi phụ huynh tìm" />
      <PaperCard>
        {visibility.kind === "verified" ? (
          <View style={styles.verified}>
            <Icon name="check_circle" color={colors.success} size={16} />
            <Text style={styles.verifiedText}>{`Đã xác minh: ${visibility.scope}`}</Text>
          </View>
        ) : null}
        {/* "Chưa xuất hiện" reads as a missing step, so it is muted; the other two state facts. */}
        <Text style={visibility.kind === "hidden" ? styles.muted : styles.text}>{visibility.message}</Text>
        {showCalendarLink ? <LinkButton title="Cập nhật lịch rảnh" align="start" onPress={onOpenCalendar} /> : null}
      </PaperCard>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingBottom: spacing.md },
  greeting: { ...typography.heading, color: colors.text },
  section: { gap: spacing.sm },
  // v2 verified pill, as GS02 (Figma 166:3172): icon and words on successSurface (success 5.79:1 on it).
  verified: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    flexShrink: 1,
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
    borderRadius: radius.full,
    backgroundColor: colors.successSurface,
  },
  verifiedText: { ...typography.label, color: colors.success, flexShrink: 1 },
  text: { ...typography.body, color: colors.text },
  muted: { ...typography.body, color: colors.textMuted },
});
