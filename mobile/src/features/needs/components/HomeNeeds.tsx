import { formatDateTime } from "@tutorbridge/shared";
import { StyleSheet, Text, View } from "react-native";
import { useStudentCalendar } from "@/features/calendar/api";
import { formatRemainingRing } from "@/features/home/format";
import { PaperSheet, SectionHeading } from "@/features/home/components/v2Primitives";
import { useParentOffers, useTutorNamesOf, type Offer } from "@/features/offers/api";
import { offerLabel, remaining, remainingHours } from "@/features/offers/status";
import { Button } from "@/shared/ui/Button";
import { ProgressRing } from "@/shared/ui/ProgressRing";
import { QueryBody } from "@/shared/ui/QueryScreen";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { colors, fonts, radius, shadows, spacing, typography } from "@/shared/ui/theme";
import { useNeeds } from "../api";
import { knownFreeTime } from "../freeTime";
import { homeDraftCard, type Need } from "../summary";

type Props = {
  student: { id: string; displayName: string };
  /** PH04 for a new need of this child. */
  onCreateNeed: () => void;
  /** PH04 for this draft. */
  onContinueNeed: (needId: string) => void;
  /** PH09's offer screen for a waiting offer ("Xem đề nghị"). */
  onOpenOffer: (offerId: string) => void;
  /** For tests; "còn 2 ngày" counts from the device clock otherwise. */
  now?: Date;
};

/**
 * PH01's need block (v2 paper style):
 * shows the prompt card when the child has no need yet, or "VIỆC ĐANG CHỜ" when there are
 * pending offers or an incomplete draft for this child. Hidden when confirmed with no pending items.
 */
export function HomeNeeds({ student, onCreateNeed, onContinueNeed, onOpenOffer, now = new Date() }: Props) {
  const needs = useNeeds(student.id);
  const calendar = useStudentCalendar(student.id);
  const freeTime = knownFreeTime(calendar);
  const offersRead = useParentOffers();
  const offers = offersRead.isError ? [] : (offersRead.offers ?? []);
  const needIds = new Set((needs.data?.pages ?? []).flatMap((page) => page.items.map((need) => need.id)));
  const waiting = offers
    .filter((offer) => offer.state === "PENDING" && needIds.has(offer.needId))
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  const tutorNames = useTutorNamesOf(waiting.map((offer) => offer.tutorId));

  return (
    <QueryBody query={needs}>
      {(data) => {
        const loaded: Need[] = data.pages.flatMap((page) => page.items);
        if (loaded.length === 0) {
          return (
            <PaperSheet style={styles.emptyNeedCard}>
              <Text accessibilityRole="header" style={styles.emptyHeading}>
                {`${student.displayName} chưa có nhu cầu học kèm.`}
              </Text>
              <Text style={styles.body}>
                Nhập mục tiêu, ngân sách mỗi buổi và giờ rảnh của con. Hệ thống lọc gia sư đáp ứng đủ điều kiện để bạn chọn.
              </Text>
              <Button title="Tạo nhu cầu học kèm" trailingChevron fullWidth onPress={onCreateNeed} />
            </PaperSheet>
          );
        }
        const draft = loaded.find((need) => need.status === "DRAFT");
        if (!draft && waiting.length === 0) return null;
        return (
          <View style={styles.block}>
            <SectionHeading
              label="VIỆC ĐANG CHỜ"
              accessibilityLabel="Việc đang chờ"
              right={waiting.length > 0 ? { kind: "badge", text: "Chưa giữ chỗ", tone: "accent" } : undefined}
            />
            {waiting.map((offer) => (
              <WaitingOffer
                key={offer.id}
                offer={offer}
                tutorName={tutorNames.get(offer.tutorId)}
                now={now}
                onOpen={onOpenOffer}
              />
            ))}
            {draft ? <DraftNeedItem draft={draft} freeTime={freeTime} onContinue={onContinueNeed} /> : null}
          </View>
        );
      }}
    </QueryBody>
  );
}

function WaitingOffer({
  offer,
  tutorName,
  now,
  onOpen,
}: {
  offer: Offer;
  tutorName?: string;
  now: Date;
  onOpen: (offerId: string) => void;
}) {
  const status = offerLabel(offer);
  return (
    <View style={styles.offerCard}>
      <View style={styles.offerTop}>
        <ProgressRing
          size={40}
          progress={remainingHours(offer.expiresAt, now) / 48}
          label={formatRemainingRing(offer.expiresAt, now)}
          tone="accent"
          accessibilityLabel={`Hết hạn ${remaining(offer.expiresAt, now)}`}
        />
        <View style={styles.offerCopy}>
          <StatusLabel {...status} />
          <Text style={styles.offerTitle}>{tutorName ? `Đề nghị gửi ${tutorName}` : "Đề nghị"}</Text>
        </View>
      </View>
      <Text style={styles.body}>
        {`Hết hạn lúc ${formatDateTime(offer.expiresAt)} (${remaining(offer.expiresAt, now)}). Chưa giữ chỗ cho tới khi gia sư chấp nhận.`}
      </Text>
      <Button variant="secondary" size="md" title="Xem đề nghị" trailingChevron fullWidth onPress={() => onOpen(offer.id)} />
    </View>
  );
}

function DraftNeedItem({
  draft,
  freeTime,
  onContinue,
}: {
  draft: Need;
  freeTime: ReturnType<typeof knownFreeTime>;
  onContinue: (needId: string) => void;
}) {
  const card = homeDraftCard(draft, freeTime);
  return (
    <PaperSheet style={styles.draftCard}>
      <View style={styles.draftTop}>
        <Text style={styles.draftTitle}>{card.title}</Text>
        <View style={styles.draftBadge}>
          <Text style={styles.draftBadgeText}>Nháp</Text>
        </View>
      </View>
      <Text style={styles.body}>{card.body}</Text>
      <Button
        variant="primary"
        size="md"
        title="Tiếp tục nhập"
        trailingChevron
        fullWidth
        onPress={() => onContinue(draft.id)}
      />
    </PaperSheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.section },
  emptyNeedCard: { paddingVertical: 15, paddingHorizontal: 15, gap: 10 },
  emptyHeading: { ...typography.cardTitle, color: colors.text },
  body: { ...typography.bodySm, color: colors.textMuted },
  offerCard: {
    backgroundColor: colors.card,
    borderWidth: 1.2,
    borderColor: colors.accentBorder,
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
    boxShadow: shadows.paper,
  },
  offerTop: { flexDirection: "row", alignItems: "center", gap: 11 },
  offerCopy: { flex: 1, minWidth: 0, gap: 4 },
  offerTitle: { ...typography.cardTitle, fontSize: 14.5, color: colors.text },
  draftCard: { paddingVertical: 14, paddingHorizontal: 15, gap: 8 },
  draftTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  draftTitle: { ...typography.rowTitle, fontSize: 13.5, color: colors.text, flex: 1 },
  draftBadge: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.xs,
    paddingVertical: 2,
    paddingHorizontal: 7,
  },
  draftBadgeText: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 14, color: colors.primary },
});
