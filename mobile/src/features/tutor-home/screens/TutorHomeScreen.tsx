// GS01 Trang chủ gia sư (UC03, UC07; FR-05). Thiết kế: docs/design/ui/screens/GS01.md, v2 (Đính, 17/11/2026).
// TB-14b: hồ sơ, xác minh, lịch rảnh. #14: buổi sắp tới, đề nghị đang chờ trong "Việc cần làm" và "Thông báo
// mới" (Đính, 01/12/2026); thanh tab ở #205.
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { formatVnd } from "@tutorbridge/shared";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { BentoStat } from "@/shared/ui/BentoStat";
import { Notice } from "@/shared/ui/Notice";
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
      title="Tổng quan giảng dạy"
      padded={false}
      header={<BrandHeader variant="editorial" title="Tổng quan giảng dạy" titleSize={23}
        eyebrow={`${new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Ho_Chi_Minh" }).format(now())} · Gia sư Toán 8`}
        right={<View style={styles.profileChip}><Icon name="person" size={24} /><View><Text style={styles.chipTitle}>Hồ sơ gia sư</Text><Text style={styles.chipMeta}>Gia sư Toán 8</Text></View></View>}
        tags={received !== undefined ? [{ label: `${waiting.length} đề nghị chờ`, tone: "accent" }] : undefined} />}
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
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {waiting.length > 0 ? <View style={styles.section}>
              <SectionHeader title="Đề nghị chờ trả lời" />
              {waiting.map((offer) => <OfferTaskCard key={offer.id} offer={offer} now={now()} onOpen={onOpenOffer} />)}
            </View> : received !== undefined ? <NoTaskCard /> : offersRead.isError ? <Notice tone="warning" message="Không tải được đề nghị chờ. Mở Đề nghị để thử lại." /> : null}
            <BentoStat items={[
              { ring: { size: 42, progress: visibility.kind === "verified" ? 1 : 0, label: visibility.kind === "verified" ? "✓" : "–", tone: "success", accessibilityLabel: visibility.kind === "verified" ? "Hồ sơ đã xác minh" : "Hồ sơ chưa xác minh" }, label: "Hồ sơ xác thực", value: visibility.kind === "verified" ? "Toán 8" : "Chưa xác minh", caption: data.profile ? `${formatVnd(data.profile.rateVnd60)}/60p` : "Chưa có học phí" },
              { ring: { size: 42, progress: 0, label: classes.isError || !classes.data ? "–" : String(classes.data.items.filter((item) => item.nextSession !== null && item.class.state !== "ENDED").length), tone: "accent", accessibilityLabel: "Số lớp có buổi sắp tới" }, label: "Lịch dạy", value: classes.isError || !classes.data ? "Chưa tải được" : `${classes.data.items.filter((item) => item.nextSession !== null && item.class.state !== "ENDED").length} lớp sắp học`, caption: "Xem lịch dạy", valueTone: "accent" },
            ]} />
            <UpcomingSessions role="TUTOR" query={classes} onSessions={onClassSessions} />
            <AssignedClasses query={classes} onOpenClass={onOpenClass} />
            {visibilityFirst ? listing : null}
            {tasks.length > 0 || waiting.length > 0 || received !== undefined ? (
              <View style={styles.section}>
                {/* v2 ruled section heading (Figma 90:580, #278). */}
                <SectionHeader title="Việc cần làm" />
                {/* Frame "Dữ liệu xấu nhất": the offers first, then the steps. */}
                {tasks.map((task) => (
                  <TaskCard key={`${task.kind}-${task.title}`} task={task} onOpen={onOpen} />
                ))}
                {/* Frame "Chưa có lớp", once the offers are known to hold none. */}
              </View>
            ) : null}
            {/* Figma 23:618: after "Việc cần làm", before "Hồ sơ khi phụ huynh tìm". */}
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
  content: { gap: spacing.section, paddingHorizontal: spacing.md, paddingTop: 10, paddingBottom: spacing.md },
  profileChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4, paddingHorizontal: 8, borderRadius: radius.full, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.card },
  chipTitle: { ...typography.micro, color: colors.text },
  chipMeta: { ...typography.dockLabel, color: colors.textMuted },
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
