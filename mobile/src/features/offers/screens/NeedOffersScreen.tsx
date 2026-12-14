// PH09 Danh sách đề nghị của một nhu cầu (UC06; FR-17). Thiết kế: docs/design/ui/screens/PH09.md
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useEffect, useState } from "react";
import { FilterChips, SectionHeading } from "@/features/home/components/v2Primitives";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { TicketCard } from "@/shared/ui/TicketCard";
import { ProgressRing } from "@/shared/ui/ProgressRing";
import { StudentPill } from "@/shared/ui/StudentSwitcher";
import { useNeed, type NeedRevision } from "@/features/needs/api";
import { useStudents } from "@/features/students/api";
import { Button } from "@/shared/ui/Button";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Notice } from "@/shared/ui/Notice";
import { paperCardStyle } from "@/shared/ui/PaperCard";
import { QueryBody, QueryScreen, type QueryState } from "@/shared/ui/QueryScreen";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, minTouchSize, spacing, typography } from "@/shared/ui/theme";
import { useCancelOffer, useNeedOffers, useOffer, useTutorNamesOf, type Offer } from "../api";
import { offerLabel, offerLine, sortOffers, termsLine } from "../status";

type Child = { id: string; displayName: string; grade: number };
type Props = {
  needId: string;
  /** Set by the detail screen after a cancel: the list says which offer was cancelled. */
  cancelledOfferId?: string;
  onBack: () => void;
  onOpenOffer: (offerId: string) => void;
  onOpenClass: (classId: string) => void;
  /** "Xem gia sư phù hợp": PH06 of this need. */
  onFindTutors: () => void;
  onOtherChild: () => void;
  onManageStudents: () => void;
  now?: () => Date;
};

/** Every offer the parent sent for one need, as the server holds them; waiting ones first. */
export function NeedOffersScreen({
  needId,
  cancelledOfferId,
  onBack,
  onOpenOffer,
  onOpenClass,
  onFindTutors,
  now = () => new Date(),
}: Props) {
  const [filter, setFilter] = useState<"all" | "pending" | "accepted">("all");
  const need = useNeed(needId);
  const students = useStudents();
  const offers = useNeedOffers(needId);
  const names = useTutorNamesOf(offers.offers?.map((offer) => offer.tutorId) ?? []);
  const errors = [need.error, students.error, offers.error].filter((error) => error !== null);
  const query: QueryState<{ need: NeedRevision; students: Child[]; offers: Offer[] }> = {
    isPending: errors.length === 0 && (need.isPending || students.isPending || offers.offers === undefined),
    isError: errors.length > 0,
    error: errors[0] ?? null,
    data:
      need.data && students.data && offers.offers
        ? { need: need.data, students: students.data.pages.flatMap((page) => page.items), offers: offers.offers }
        : undefined,
    refetch: () => Promise.all([need.refetch(), students.refetch(), offers.refetch()]),
  };
  const child = students.data?.pages.flatMap((page) => page.items).find((child) => child.id === need.data?.data.studentId);
  return (
    <QueryScreen title="Đề nghị đã gửi" header={<View style={styles.brand}><BrandHeader variant="editorial" title="Đề nghị đã gửi" titleSize={23} eyebrow="Theo dõi lời mời" right={child ? <StudentPill name={child.displayName} grade={child.grade} /> : undefined} action={<Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.back}><Text style={styles.name}>‹</Text></Pressable>} /></View>} onBack={onBack} query={query}>
      {(loaded) => {
        const cancelled = loaded.offers.find((offer) => offer.id === cancelledOfferId && offer.state === "CANCELLED");
        const empty = loaded.offers.length === 0;
        return (
          <View style={styles.fill}>
            <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={styles.content}>
              <FilterChips options={[{key: "all", label: `Tất cả (${loaded.offers.length})`}, {key: "pending", label: `Chờ trả lời (${loaded.offers.filter((o) => o.state === "PENDING").length})`}, {key: "accepted", label: `Đã chốt (${loaded.offers.filter((o) => o.state === "ACCEPTED").length})`}]} value={filter} onChange={setFilter} />
              {!empty && !loaded.offers.some((offer) => filter === "all" || offer.state === (filter === "pending" ? "PENDING" : "ACCEPTED")) ? <Notice tone="info" message="Không có đề nghị trong nhóm này." /> : null}
              {empty ? (
                <Notice tone="info" message="Bạn chưa gửi đề nghị nào cho nhu cầu này. Chọn gia sư trong danh sách gợi ý để gửi." />
              ) : (
                <>
                  {cancelled ? (
                    <Notice tone="success" message={`Đã hủy đề nghị gửi ${nameOf(names, cancelled.tutorId)}.`} />
                  ) : null}
                  <SectionHeading label={filter === "accepted" ? "ĐÃ CHỐT LỚP" : "THEO DÕI ĐỀ NGHỊ"} />
                  {sortOffers(loaded.offers).filter((offer) => filter === "all" || offer.state === (filter === "pending" ? "PENDING" : "ACCEPTED")).map((offer) => (
                    <OfferCard
                      key={offer.id}
                      offer={offer}
                      name={nameOf(names, offer.tutorId)}
                      now={now()}
                      onOpen={() => onOpenOffer(offer.id)}
                      onOpenClass={onOpenClass}
                    />
                  ))}
                </>
              )}
            </ScrollView>
            {empty ? (
              <StickyActionBar>
                <Button title="Xem gia sư phù hợp" onPress={onFindTutors} />
              </StickyActionBar>
            ) : null}
          </View>
        );
      }}
    </QueryScreen>
  );
}

/** A tutor whose public profile is hidden now has no name to show: "Gia sư" stands in. */
export function nameOf(names: Map<string, string>, tutorId: string): string {
  return names.get(tutorId) ?? "Gia sư";
}

function OfferCard({
  offer,
  name,
  now,
  onOpen,
  onOpenClass,
}: {
  offer: Offer;
  name: string;
  now: Date;
  onOpen: () => void;
  onOpenClass: (classId: string) => void;
}) {
  const [withdrawing, setWithdrawing] = useState(false);
  const label = offerLabel(offer);
  const line = offerLine(offer, now);
  // Only the open offer and the class stay in front; the others are kept for reference, muted.
  const open = offer.state === "PENDING" || offer.state === "ACCEPTED";
  const hours = Math.max(0, Math.ceil((new Date(offer.expiresAt).getTime() - now.getTime()) / 3_600_000));
  if (offer.state === "PENDING") return <TicketCard tone="accent" emphasized stub={<>
    <View style={styles.pendingHeader}><ProgressRing size={40} tone="accent" progress={hours / 48} label={`${hours}h`} accessibilityLabel={`Còn ${hours} giờ để trả lời`} /><View style={styles.pendingCopy}>
    <StatusLabel label={label.label} tone={label.tone} icon={label.icon} />
    <Text style={styles.name}>{name}</Text><Text style={styles.bodyMuted}>{termsLine(offer)}</Text>
    {line ? <Text style={styles.body}>{line}</Text> : null}
    </View></View>
  </>} body={<><View style={styles.actions}><Button title="Rút đề nghị" variant="neutral" onPress={() => setWithdrawing(true)} /><Link title="Xem chi tiết đề nghị ›" label={`Xem chi tiết đề nghị gửi ${name}`} onPress={onOpen} /></View>{withdrawing ? <WithdrawOffer offerId={offer.id} name={name} onClose={() => setWithdrawing(false)} /> : null}</>} />;
  return (
    <View style={[styles.card, !open && styles.cardMuted]}>
      <StatusLabel label={label.label} tone={label.tone} icon={label.icon} />
      <Text style={[styles.name, !open && styles.muted]} numberOfLines={2}>
        {name}
      </Text>
      <Text style={styles.bodyMuted}>{termsLine(offer)}</Text>
      {line ? <Text style={[styles.body, !open && styles.muted]}>{line}</Text> : null}
      {offer.state === "ACCEPTED" && offer.classId ? (
        <Link title="Xem lớp" label={`Xem lớp với ${name}`} onPress={() => onOpenClass(offer.classId as string)} />
      ) : null}
    </View>
  );
}

/** Fetch the current revision only when opening the confirmation, never submit a list revision as an ETag. */
function WithdrawOffer({ offerId, name, onClose }: { offerId: string; name: string; onClose: () => void }) {
  const query = useOffer(offerId);
  const cancel = useCancelOffer();
  const stale = cancel.state === "failed" && cancel.error?.kind === "stale";
  const unknown = cancel.state === "unknown";
  useEffect(() => {
    if (cancel.state === "confirmed") onClose();
  }, [cancel.state, onClose]);
  return (
    <ConfirmSheet
      visible
      title={`Rút đề nghị gửi ${name}?`}
      message="Gia sư sẽ không thể chấp nhận đề nghị này sau khi bạn rút."
      confirmTitle="Xác nhận rút đề nghị"
      busy={cancel.state === "sending"}
      confirmDisabled={!query.data || query.isError || query.data.data.state !== "PENDING" || stale || unknown}
      onCancel={() => { if (!unknown) onClose(); }}
      onConfirm={() => { if (query.data) void cancel.submit({ offerId, etag: query.data.etag }); }}
    >
      <QueryBody query={query}>
        {(revision) => revision.data.state !== "PENDING" ? <Notice tone="warning" message="Đề nghị không còn chờ trả lời. Không thể rút." /> : null}
      </QueryBody>
      {stale ? (
        <Notice tone="warning" message="Đề nghị đã thay đổi. Tải lại trước khi rút." action={
          <Button title="Tải lại" variant="secondary" onPress={() => {
            void query.refetch().then((result) => { if (result.isSuccess) cancel.reset(); });
          }} />
        } />
      ) : <CommandStatus command={cancel} confirmedMessage="" />}
    </ConfirmSheet>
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
  back: { minWidth: minTouchSize, minHeight: minTouchSize, alignItems: "center", justifyContent: "center" },
  brand: { marginHorizontal: -spacing.md, marginTop: -spacing.md },
  pendingHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  pendingCopy: { flex: 1, gap: spacing.xs },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  fill: { flex: 1, minHeight: 0 },
  content: { gap: spacing.lg, paddingVertical: spacing.md },
  heading: { ...typography.heading, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
  card: {
    gap: spacing.xs,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    // v2 offer card on paper (Figma 88:762, #278).
    ...paperCardStyle,
  },
  cardMuted: { backgroundColor: colors.surface, boxShadow: "none" },
  name: { ...typography.bodyStrong, color: colors.text },
  muted: { color: colors.textMuted },
  body: { ...typography.body, color: colors.text },
  bodyMuted: { ...typography.body, color: colors.textMuted },
  link: { minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center", alignSelf: "flex-start" },
  linkText: { ...typography.label, color: colors.primary },
});
