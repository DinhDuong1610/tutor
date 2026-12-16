// GS05 Chi tiết, chấp nhận và từ chối đề nghị (UC06; FR-16, FR-17; BR05; TX05, TX06). Thiết kế: docs/design/ui/screens/GS05.md
import { formatDate, formatDateTime, formatVnd } from "@tutorbridge/shared";
import { addDays } from "@/features/calendar/weekly";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { cycleScheduleText, sessionDate, sessionTime } from "@/features/matching/text";
import { labelForTeachingMode } from "@/shared/cr017Labels";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { CycleStrip } from "@/shared/ui/CycleStrip";
import { Notice } from "@/shared/ui/Notice";
import { paperCardStyle } from "@/shared/ui/PaperCard";
import { TicketCard } from "@/shared/ui/TicketCard";
import { WashiNoteCard } from "@/shared/ui/WashiNoteCard";
import { DayChipRow } from "@/shared/ui/DayChipRow";
import { ProgressRing } from "@/shared/ui/ProgressRing";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { ProposedSessionCard } from "@/shared/ui/SessionCard";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import { useAcceptOffer, useOffer, useRejectOffer, type Offer, type RejectReason } from "../api";
import { remaining, remainingHours, remainingRing } from "../status";
import { endedLine, receivedLabel, receivedLine } from "../tutorStatus";

type Props = {
  offerId: string;
  onBack: () => void;
  onOpenClass: (classId: string) => void;
  /** "Về danh sách đề nghị". */
  onOffers: () => void;
  now?: () => Date;
};

/** The reasons of the reject sheet, in the frame's order. */
const REASONS: { code: RejectReason; label: string }[] = [
  { code: "NOT_AVAILABLE", label: "Không còn rảnh các giờ này" },
  { code: "DECLINED", label: "Không nhận lớp này" },
  { code: "OTHER", label: "Lý do khác" },
];

/** Refusals after which the offer is read again: it ended, or what it was sent against changed. */
const ENDED = new Set(["OFFER_EXPIRED", "OFFER_NOT_PENDING", "SCOPE_CHANGED"]);

/**
 * A received offer as the server holds it. The tutor accepts the terms unchanged or rejects with a reason;
 * there is no counter-proposal (UC06). "Đã nhận lớp" is shown only once the server confirms the class and
 * every session (TX05).
 */
export function ReceivedOfferScreen({ offerId, onBack, onOpenClass, onOffers, now = () => new Date() }: Props) {
  const offer = useOffer(offerId);
  return (
    <QueryScreen title="Chi tiết đề nghị lớp" onBack={onBack} query={offer}>
      {(loaded) => (
        <Detail
          revision={loaded}
          now={now()}
          // True only when a fresh revision arrived: a failed reread keeps the stale one on screen.
          onReload={async () => !(await offer.refetch()).isError}
          onOpenClass={onOpenClass}
          onOffers={onOffers}
        />
      )}
    </QueryScreen>
  );
}

function Detail({
  revision,
  now,
  onReload,
  onOpenClass,
  onOffers,
}: {
  revision: { data: Offer; etag: string };
  now: Date;
  /** Reads the offer again; false when the read failed and the old revision is still on screen. */
  onReload: () => Promise<boolean>;
  onOpenClass: (classId: string) => void;
  onOffers: () => void;
}) {
  const offer = revision.data;
  const accept = useAcceptOffer();
  const reject = useRejectOffer();
  const [sheet, setSheet] = useState<"accept" | "reject" | null>(null);
  const [reason, setReason] = useState<RejectReason | null>(null);
  const [footerHeight, setFooterHeight] = useState(0);

  // The command whose outcome is on screen: only one can run, the other's buttons wait.
  const active = reject.state !== "idle" ? reject : accept;
  const busy = active.state === "sending" || active.state === "unknown";
  const stale = active.state === "failed" && active.error?.kind === "stale";
  const conflict = accept.state === "failed" && accept.error?.code === "SCHEDULE_CONFLICT";
  const ended = active.state === "failed" && ENDED.has(active.error?.code ?? "");
  const accepted = accept.state === "confirmed" ? accept.result : undefined;

  // Each runs once when its state is reached: the callbacks are new on every render of the route.
  const latest = useRef(onReload);
  useEffect(() => {
    latest.current = onReload;
  });
  useEffect(() => {
    if (ended) void latest.current();
  }, [ended]);

  // After a 412 the answer stays locked until a new revision and its ETag are on screen (INV-23): a reread
  // that fails keeps the lock, or the next answer would be sent against the stale ETag again (Codex, #288).
  const reload = async () => {
    if (!(await onReload())) return;
    accept.reset();
    reject.reset();
  };

  const pending = offer.state === "PENDING" && !accepted && reject.state !== "confirmed";
  const label = receivedLabel(accepted ? { state: "ACCEPTED", reasonCode: null } : offer);
  const classId = accepted?.id ?? offer.classId;
  const count = offer.schedule.length;
  const hoursLeft = remainingHours(offer.expiresAt, now);

  let bar;
  if (pending) {
    bar = (
      <>
        {stale ? (
          <Notice
            tone="warning"
            message="Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại."
            action={<Button variant="secondary" title="Tải lại" onPress={() => void reload()} />}
          />
        ) : conflict || ended ? null : (
          <CommandStatus command={active} confirmedMessage="" />
        )}
        <View style={styles.row}>
          <View style={styles.reject}>
            <Button
              variant="secondary"
              title="Từ chối"
              busy={reject.state === "sending"}
              disabled={stale || busy}
              onPress={() => setSheet("reject")}
            />
          </View>
          <View style={styles.accept}>
            <Button
              title="Chấp nhận và chốt lớp"
              busy={accept.state === "sending"}
              disabled={stale || busy}
              onPress={() => setSheet("accept")}
            />
          </View>
        </View>
      </>
    );
  } else {
    bar = (
      <>
        {classId && (accepted || offer.state === "ACCEPTED") ? <Button title="Xem lớp" onPress={() => onOpenClass(classId)} /> : null}
        <Button variant={classId ? "secondary" : "primary"} title="Về danh sách đề nghị" onPress={onOffers} />
      </>
    );
  }

  return (
    <View style={styles.fill}>
      <ScrollView testID="received-offer-scroll" style={{ flex: 1, minHeight: 0 }} contentContainerStyle={[styles.content, { paddingBottom: footerHeight + spacing.lg }]}>
        <Outcome offer={offer} accepted={accepted !== undefined} rejected={reject.state === "confirmed"} conflict={conflict} count={count} />
        {ended && active.error ? <Notice tone="danger" message={active.error.problem.title} /> : null}
        <Text style={styles.caption}>{`Phụ huynh gửi lúc ${formatDateTime(offer.sentAt)}`}</Text>
        {/* v2 OfferDetailTicket (Figma 166:2838): state, deadline and terms on one paper card. */}
        <TicketCard tone={pending ? "accent" : "info"} emphasized={pending} stub={<>
          <View style={styles.heroRow}>
          {pending ? <ProgressRing size={44} tone="accent" progress={hoursLeft / 48} label={remainingRing(offer.expiresAt, now)} accessibilityLabel={`${remaining(offer.expiresAt, now)} phản hồi`} /> : null}
          <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={styles.strong}>
            {`Lớp Toán 8, đại số · ${labelForTeachingMode(offer.location?.teachingMode ?? "ONLINE")}`}
          </Text>
          <StatusLabel label={label.label} tone={label.tone} icon={label.icon} />
          {pending ? (
            <Text style={styles.strong}>
              {`Hạn phản hồi: ${formatDateTime(offer.expiresAt)} (${remaining(offer.expiresAt, now)}). Sau giờ này đề nghị tự hết hạn.`}
            </Text>
          ) : null}
          </View></View>
          {!pending && offer.state === "REJECTED" ? <Text style={styles.body}>{receivedLine(offer, now)}</Text> : null}
          <View style={styles.specs}>
            <OfferSpec label="Chu kỳ" value={`${count} buổi · ${offer.durationMinutes}p`} />
            <OfferSpec label="Học phí" value={formatVnd(offer.priceVndSession)} />
            <OfferSpec label="Tổng dự kiến" value={formatVnd(offer.priceVndSession * count)} />
          </View>
          <Text style={styles.caption}>{`Giá ${formatVnd(offer.rateVnd60)} / 60 phút`}</Text>
        </>} body={<>
          <Text style={styles.strong}>{`Lịch đề xuất (${formatDate(offer.cycleStartDate)} – ${formatDate(addDays(offer.cycleStartDate, 27))})`}</Text>
          <DayChipRow size="md" days={(["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const).map((key) => ({ key, state: offer.schedule.some((window) => sessionDate(window.start).weekday === key) ? "selected" : "idle" }))} />
          {offer.state === "ACCEPTED" || accepted ? (
          <CycleStrip
            heading={cycleScheduleText(offer.schedule)}
            marks={Array.from({ length: 4 }, () => Array.from({ length: offer.frequencyPer7Days }, () => "scheduled" as const))}
            caption="Chấm đặc: buổi đã chốt."
          />
        ) : (
          <CycleStrip
            heading={cycleScheduleText(offer.schedule)}
            perWeek={offer.frequencyPer7Days}
            caption="Vòng nét đứt: buổi trong đề nghị, chưa chốt, chưa giữ chỗ."
          />
        )}</>} />
        {offer.location?.teachingMode === "IN_PERSON" ? (
          <View style={styles.locationBox}>
            <Text style={styles.locationTitle}>
              {`⌖ Học trực tiếp tại ${offer.location.wardName?.trim() || (offer.location.wardCode ? `Mã xã/phường ${offer.location.wardCode}` : "khu vực đã chọn")}`}
            </Text>
            <Text style={styles.locationHint}>
              {offer.travelBufferMinutes != null
                ? `Số nhà trao đổi sau khi chốt lớp. Lịch đã tính ${offer.travelBufferMinutes} phút đệm di chuyển của bạn.`
                : "Số nhà trao đổi sau khi chốt lớp. Lịch đã tính 30 phút đệm di chuyển của bạn."}
            </Text>
          </View>
        ) : null}
        {pending ? (
          // v2 OP25Note (Figma 166:2885), without the internal code "OP-25" (GS05.md).
          <Notice tone="info" message="Tên học sinh được ẩn cho đến khi bạn chấp nhận và lớp được chốt." />
        ) : null}
        <SectionHeader title="Mục tiêu học tập từ phụ huynh" />
        <WashiNoteCard
          title="Mục tiêu từ phụ huynh"
          quote={`“${offer.goalSnapshot}”`}
          signature={
            offer.location
              ? `Học sinh Lớp 8 · ${labelForTeachingMode(offer.location.teachingMode)} (${Math.round(offer.rateVnd60 / 1000)}k / 60 phút)`
              : undefined
          }
        />
        {pending ? (
          <>
            <View style={styles.sessions}>
              <SectionHeader title={`Đủ ${count} buổi`} />
              {offer.schedule.map((window) => (
                <ProposedSessionCard key={window.start} date={sessionDate(window.start)} time={sessionTime(window)} />
              ))}
            </View>
            <Text style={styles.bodyMuted}>
              Chấp nhận là đồng ý nguyên bản các điều kiện và toàn bộ buổi học. Muốn đổi giờ hay học phí, hãy từ chối; phụ huynh có thể gửi đề nghị mới.
            </Text>
          </>
        ) : null}
      </ScrollView>
      <StickyActionBar flat onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}>{bar}</StickyActionBar>
      <ConfirmSheet
        visible={sheet === "accept"}
        title="Chấp nhận đề nghị này?"
        message={`Bạn đồng ý dạy đủ ${count} buổi theo đúng giờ và học phí trên. Lớp chỉ được chốt khi hệ thống đặt được toàn bộ buổi; nếu có buổi trùng lịch, sẽ không buổi nào được đặt.`}
        confirmTitle="Chấp nhận đề nghị"
        onConfirm={() => {
          setSheet(null);
          reject.reset();
          void accept.submit({ offerId: offer.id, etag: revision.etag });
        }}
        onCancel={() => setSheet(null)}
      />
      <ConfirmSheet
        visible={sheet === "reject"}
        title="Từ chối đề nghị"
        message="Phụ huynh sẽ thấy lý do bạn chọn."
        confirmTitle="Từ chối đề nghị"
        confirmDisabled={reason === null}
        onConfirm={() => {
          if (reason === null) return;
          setSheet(null);
          accept.reset();
          void reject.submit({ offerId: offer.id, etag: revision.etag, reasonCode: reason });
        }}
        onCancel={() => setSheet(null)}
      >
        {/* The note for the parent stays hidden until #231: Lát 1 takes a reason code only (Đính, #72; BR07). */}
        <View accessibilityRole="radiogroup" accessibilityLabel="Lý do từ chối" style={styles.reasons}>
          {REASONS.map((option) => {
            const checked = reason === option.code;
            return (
              <Pressable
                key={option.code}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ checked }}
                onPress={() => setReason(option.code)}
                style={[styles.reason, checked && styles.reasonChecked]}
              >
                <View style={[styles.dot, checked && styles.dotChecked]}>{checked ? <View style={styles.dotInner} /> : null}</View>
                <Text style={styles.reasonText}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </ConfirmSheet>
    </View>
  );
}

/** The notice at the top: the answer just confirmed, a refused accept, or why the offer ended. */
function Outcome({
  offer,
  accepted,
  rejected,
  conflict,
  count,
}: {
  offer: Offer;
  accepted: boolean;
  rejected: boolean;
  conflict: boolean;
  count: number;
}) {
  if (accepted) return <Notice tone="success" message={`Đã nhận lớp. Đủ ${count} buổi đã được đặt vào lịch của bạn.`} />;
  if (rejected) return <Notice tone="success" message="Đã từ chối đề nghị. Phụ huynh sẽ thấy lý do bạn chọn." />;
  if (conflict) {
    // The server does not say which session clashes, so the frame's date and time are left out (Đính, #72).
    return (
      <Notice
        tone="danger"
        message="Chưa nhận được lớp: có buổi trùng lịch. Không buổi nào được đặt. Phụ huynh có thể gửi đề nghị mới với lịch khác."
      />
    );
  }
  if (offer.state === "EXPIRED") {
    return <Notice tone="warning" message={`Đề nghị đã hết hạn lúc ${formatDateTime(offer.expiresAt)}. Không thể chấp nhận nữa.`} />;
  }
  const line = endedLine(offer);
  return line ? <Notice tone="info" message={line} /> : null;
}

const DOT = 20;

function OfferSpec({ label, value }: { label: string; value: string }) {
  return <View style={styles.spec}><Text style={styles.caption}>{label}</Text><Text style={styles.specValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  specs: { flexDirection: "row", backgroundColor: colors.card, borderRadius: 10, paddingVertical: spacing.sm },
  spec: { flex: 1, alignItems: "center", gap: 3, paddingHorizontal: spacing.xs, borderRightWidth: 1, borderRightColor: colors.rule },
  specValue: { ...typography.buttonSm, color: colors.primary, textAlign: "center" },
  fill: { flex: 1, minHeight: 0 },
  content: { gap: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl * 4 },
  caption: { ...typography.caption, color: colors.textMuted },
  ticket: { gap: spacing.sm, padding: spacing.md, ...paperCardStyle },
  strong: { ...typography.bodyStrong, color: colors.text },
  body: { ...typography.body, color: colors.text },
  bodyMuted: { ...typography.body, color: colors.textMuted },
  sessions: { gap: spacing.sm },
  // v2 footer (Figma 166:2898): "Từ chối" small on the left, the accept wide on the right; at 200% text they wrap.
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  reject: { flexGrow: 1, flexBasis: 96 },
  accept: { flexGrow: 3, flexBasis: 200 },
  reasons: { gap: spacing.sm },
  reason: {
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  reasonChecked: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.infoSurface },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, borderColor: colors.textMuted, alignItems: "center", justifyContent: "center" },
  dotChecked: { borderColor: colors.primary },
  dotInner: { width: DOT / 2, height: DOT / 2, borderRadius: DOT / 4, backgroundColor: colors.primary },
  reasonText: { ...typography.body, color: colors.text, flexShrink: 1 },
  locationBox: {
    backgroundColor: colors.infoSurface,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  locationTitle: { ...typography.bodyStrong, color: colors.info },
  locationHint: { ...typography.caption, color: colors.textMuted },
});
