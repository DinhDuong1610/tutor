// GS05 Danh sách đề nghị nhận lớp (UC06; FR-16, FR-17). Thiết kế: docs/design/ui/screens/GS05.md
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatDivisionLocation } from "@/shared/cr017Labels";
import { Notice } from "@/shared/ui/Notice";
import { paperCardStyle } from "@/shared/ui/PaperCard";
import { QueryScreen, type QueryState } from "@/shared/ui/QueryScreen";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { colors, minTouchSize, spacing, typography } from "@/shared/ui/theme";
import { useReceivedOffers, type Offer } from "../api";
import { sortOffers, termsLine } from "../status";
import { receivedLabel, receivedLine } from "../tutorStatus";

type Props = {
  onBack: () => void;
  onOpenOffer: (offerId: string) => void;
  onOpenClass: (classId: string) => void;
  now?: () => Date;
};

/**
 * Every offer the tutor received, as the server holds them; waiting ones first. No child's name: an offer
 * does not carry it before the class is set (OP-25).
 */
export function ReceivedOffersScreen({ onBack, onOpenOffer, onOpenClass, now = () => new Date() }: Props) {
  const offers = useReceivedOffers();
  const query: QueryState<Offer[]> = {
    isPending: offers.error === null && offers.offers === undefined,
    isError: offers.error !== null,
    error: offers.error,
    data: offers.offers,
    refetch: () => offers.refetch(),
  };
  return (
    <QueryScreen title="Đề nghị nhận lớp" onBack={onBack} query={query}>
      {(loaded) => (
        <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={styles.content}>
          {loaded.length === 0 ? (
            <Notice tone="info" message="Chưa có đề nghị nào. Đề nghị từ phụ huynh sẽ hiện ở đây và trong Thông báo." />
          ) : (
            <>
              <Text style={styles.caption}>
                Đề nghị đang chờ lên đầu. Đề nghị chưa giữ chỗ trong lịch của bạn cho tới khi bạn chấp nhận và lớp được chốt.
              </Text>
              {sortOffers(loaded).map((offer) => (
                <OfferCard key={offer.id} offer={offer} now={now()} onOpen={() => onOpenOffer(offer.id)} onOpenClass={onOpenClass} />
              ))}
            </>
          )}
        </ScrollView>
      )}
    </QueryScreen>
  );
}

function OfferCard({
  offer,
  now,
  onOpen,
  onOpenClass,
}: {
  offer: Offer;
  now: Date;
  onOpen: () => void;
  onOpenClass: (classId: string) => void;
}) {
  const label = receivedLabel(offer);
  const line = receivedLine(offer, now);
  const open = offer.state === "PENDING" || offer.state === "ACCEPTED";
  return (
    <View style={[styles.card, !open && styles.cardMuted]}>
      <StatusLabel label={label.label} tone={label.tone} icon={label.icon} />
      {/* The contract has no subject: the parent's goal names the class (GS05.md, "Khác so với đặc tả"). */}
      <Text style={[styles.title, !open && styles.muted]} numberOfLines={2}>
        {offer.goalSnapshot}
      </Text>
      <Text style={styles.bodyMuted}>{termsLine(offer)}</Text>
      {offer.location ? <Text style={styles.bodyMuted}>{formatDivisionLocation(offer.location)}</Text> : null}
      {line ? <Text style={[styles.body, !open && styles.muted]}>{line}</Text> : null}
      {/* Every card opens its detail: an ended offer says why there (frames "Đã hết hạn", "Phụ huynh đã hủy"). */}
      {offer.state === "ACCEPTED" && offer.classId ? (
        <Link title="Xem lớp" label="Xem lớp của đề nghị này" onPress={() => onOpenClass(offer.classId as string)} />
      ) : (
        <Link title="Xem đề nghị" label={`Xem đề nghị: ${offer.goalSnapshot}`} onPress={onOpen} />
      )}
    </View>
  );
}

function Link({ title, label, onPress }: { title: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.link}>
      <Text style={styles.linkText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm, paddingVertical: spacing.sm },
  caption: { ...typography.caption, color: colors.textMuted },
  // v2 paper card, as PH09 (Figma 88:762, #278).
  card: { gap: spacing.xs, padding: spacing.md, ...paperCardStyle },
  cardMuted: { backgroundColor: colors.surface, boxShadow: "none" },
  title: { ...typography.bodyStrong, color: colors.text },
  muted: { color: colors.textMuted },
  body: { ...typography.caption, color: colors.text },
  bodyMuted: { ...typography.caption, color: colors.textMuted },
  link: { minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center", alignSelf: "flex-start" },
  linkText: { ...typography.label, color: colors.primary },
});
