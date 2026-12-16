// PH08 Xem lại và gửi đề nghị (UC06; FR-15, FR-17; BR02, BR04, BR05). Thiết kế: docs/design/ui/screens/PH08.md
import { formatDate, formatDateTime, formatVnd } from "@tutorbridge/shared";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { AvatarBadge, SectionHeading } from "@/features/home/components/v2Primitives";
import { useMatchingRun, type Candidate, type MatchingRun } from "@/features/matching/api";
import { ChildOfNeed } from "@/features/matching/components/ChildOfNeed";
import { distanceText, verifiedLabels, sessionDate, sessionTime } from "@/features/matching/text";
import { useNeed, type NeedRevision } from "@/features/needs/api";
import { useAdminDivisionNames } from "@/features/needs/divisions";
import { cycleText } from "@/features/needs/review";
import { useStudents } from "@/features/students/api";
import { labelForTeachingMode } from "@/shared/cr017Labels";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { SpecRow } from "@/shared/ui/SpecRow";
import { ScheduleChips } from "@/features/matching/components/ScheduleChips";
import { addDays } from "@/features/calendar/weekly";
import { Notice } from "@/shared/ui/Notice";
import { paperCardStyle } from "@/shared/ui/PaperCard";
import { PriceBlock } from "@/shared/ui/PriceBlock";
import { TicketCard } from "@/shared/ui/TicketCard";
import { QueryScreen, type QueryState } from "@/shared/ui/QueryScreen";
import { ProposedSessionCard } from "@/shared/ui/SessionCard";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, fonts, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import { TERMS_CHANGED, useSendOffer, type Offer } from "../api";

type Child = { id: string; displayName: string; grade: number };
type Props = {
  needId: string;
  runId: string;
  tutorId: string;
  onBack: () => void;
  /** "Tìm lại gia sư": PH06 of this need, for a search with current prices and calendars. */
  onFindAgain: () => void;
  /** "Sửa nhu cầu": PH04 of this need. */
  onEdit: () => void;
  /** "Xem đề nghị": the need's offers (PH09). */
  onViewOffers: () => void;
  onOtherChild: () => void;
  onManageStudents: () => void;
};

/**
 * The terms of one candidate, sent as they are (UC06). Nothing is held before the tutor accepts (BR05): the
 * server checks the need version, the run, the tutor's price and calendar and every session again, and the
 * screen says "Đã gửi" only after its 201.
 */
export function SendOfferScreen({ needId, runId, tutorId, onBack, onFindAgain, onEdit, onViewOffers, onOtherChild, onManageStudents }: Props) {
  const run = useMatchingRun(runId);
  const need = useNeed(needId);
  const students = useStudents();
  const send = useSendOffer();
  const errors = [run.error, need.error, students.error].filter((error) => error !== null);
  const query: QueryState<{ run: MatchingRun; need: NeedRevision; students: Child[] }> = {
    isPending: errors.length === 0 && (run.isPending || need.isPending || students.isPending),
    isError: errors.length > 0,
    error: errors[0] ?? null,
    data:
      run.data && need.data && students.data
        ? { run: run.data, need: need.data, students: students.data.pages.flatMap((page) => page.items) }
        : undefined,
    refetch: () => Promise.all([run.refetch(), need.refetch(), students.refetch()]),
  };
  const sent = send.state === "confirmed" ? send.result : undefined;
  return (
    <QueryScreen title={sent ? "Đề nghị đã gửi" : "Gửi đề nghị học kèm"} onBack={onBack} query={query}>
      {(loaded) => {
        const header = (
          <ChildOfNeed
            students={loaded.students}
            childId={loaded.need.data.studentId}
            onOtherChild={onOtherChild}
            onManageStudents={onManageStudents}
          />
        );
        const candidate = loaded.run.candidates.find((c) => c.tutor.tutorId === tutorId);
        if (sent) {
          return (
            <View style={styles.fill}>
              {header}
              <Sent offer={sent} tutorName={candidate?.tutor.displayName ?? ""} onViewOffers={onViewOffers} onFindAgain={onFindAgain} />
            </View>
          );
        }
        return (
          <View style={styles.fill}>
            {header}
            <Review
              revision={loaded.need}
              run={loaded.run}
              candidate={candidate}
              send={send}
              onFindAgain={onFindAgain}
              onEdit={onEdit}
            />
          </View>
        );
      }}
    </QueryScreen>
  );
}

function Review({
  revision,
  run,
  candidate,
  send,
  onFindAgain,
  onEdit,
}: {
  revision: NeedRevision;
  run: MatchingRun;
  candidate: Candidate | undefined;
  send: ReturnType<typeof useSendOffer>;
  onFindAgain: () => void;
  onEdit: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [showSessions, setShowSessions] = useState(false);
  const [chosenMode, setChosenMode] = useState<"ONLINE" | "IN_PERSON" | null>(null);
  // The need version a send was made from, kept with it: while its outcome is in doubt, the screen shows
  // those terms and keeps "Thử lại", whatever a reread of the need says since (Codex, #276).
  const [sentFrom, setSentFrom] = useState<NeedRevision["data"] | null>(null);
  const [sentOfferMode, setSentOfferMode] = useState<"ONLINE" | "IN_PERSON" | undefined>(undefined);
  const inDoubt = (send.state === "sending" || send.state === "unknown") && sentFrom !== null;
  const need = inDoubt ? sentFrom : revision.data;
  const draft = need.draft;
  const { names: divisionNames } = useAdminDivisionNames(draft.wardCode ? [draft.wardCode] : []);
  const code = send.state === "failed" ? send.error?.code : undefined;
  // The run is of another version than the need on screen: its price and sessions are not of this version.
  const otherVersion = run.needVersionId !== need.versionId;
  // ...or the server says the need moved on (412, 409). A send in doubt is never blocked: only "Thử lại"
  // with the same key and body tells whether the first send made an offer (the server replays it first).
  const oldVersion =
    !inDoubt && (otherVersion || (send.state === "failed" && (send.error?.kind === "stale" || code === "NEED_VERSION_CHANGED")));
  const termsChanged = code !== undefined && TERMS_CHANGED.has(code);
  // A candidate the run does not have cannot be offered: the same way out as an old version.
  const blocked = oldVersion || candidate === undefined;
  // Never the terms of one version beside the price and sessions of another (Codex, #276), as on PH07.
  const shown = otherVersion ? undefined : candidate;

  const tutorMode = candidate?.tutor.teachingMode ?? "ONLINE";
  const allowOnline = tutorMode !== "IN_PERSON";
  const allowInPerson = tutorMode === "IN_PERSON" || tutorMode === "BOTH";
  const defaultBothMode: "ONLINE" | "IN_PERSON" = !allowOnline ? "IN_PERSON" : "ONLINE";
  const selectedBothMode: "ONLINE" | "IN_PERSON" =
    chosenMode === "IN_PERSON" && allowInPerson
      ? "IN_PERSON"
      : chosenMode === "ONLINE" && allowOnline
        ? "ONLINE"
        : defaultBothMode;
  const computedOfferMode: "ONLINE" | "IN_PERSON" | undefined =
    draft.teachingMode === "BOTH"
      ? selectedBothMode
      : draft.teachingMode === "ONLINE" || draft.teachingMode === "IN_PERSON"
        ? draft.teachingMode
        : undefined;
  const shownOfferMode = inDoubt ? sentOfferMode : computedOfferMode;
  const wardName = draft.wardCode
    ? (divisionNames[draft.wardCode] ?? `Mã xã/phường ${draft.wardCode}`)
    : "xã/phường đã chọn";

  const submit = () => {
    setAsking(false);
    if (!candidate) return;
    setSentFrom(revision.data);
    setSentOfferMode(computedOfferMode);
    void send.submit({
      needId: need.id,
      etag: revision.etag,
      needVersionId: need.versionId,
      runId: run.id,
      studentCalendarVersionId: run.studentCalendarVersionId,
      candidate,
      ...(computedOfferMode ? { teachingMode: computedOfferMode } : {}),
    });
  };

  let bar;
  if (blocked) {
    bar = <Button title="Tìm lại gia sư" onPress={onFindAgain} />;
  } else if (termsChanged) {
    bar = (
      <>
        <Button title="Tìm lại gia sư" onPress={onFindAgain} />
        <Button variant="secondary" title="Sửa nhu cầu" onPress={onEdit} />
      </>
    );
  } else {
    bar = <CommandStatus command={send} confirmedMessage="" />;
  }

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content}>
        {oldVersion ? (
          <Notice
            tone="warning"
            message="Nhu cầu đã có bản mới từ lúc bạn tìm. Đề nghị này dựa trên bản cũ nên không gửi được. Tìm lại từ bản đang hiệu lực."
          />
        ) : blocked ? (
          // A tutor the run does not have (an old or wrong link): PH07's "Không còn khả dụng" (Huy, #276).
          <>
            <Notice tone="danger" message="Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem." />
            <Text style={styles.bodyMuted}>Hồ sơ có thể đã ẩn hoặc thay đổi. Quay lại danh sách và tìm lại để có kết quả mới.</Text>
          </>
        ) : termsChanged ? (
          <Notice tone="warning" message="Giá hoặc lịch của gia sư đã thay đổi. Hãy xem lại trước khi gửi." />
        ) : null}
        {shown ? (
          <>
            <TicketCard tone="info" stub={<>
              <View style={styles.tutorRow}>
                <AvatarBadge name={shown.tutor.displayName} size={48} tone="info" />
                <View style={styles.tutorName}>
                  <Text style={styles.label}>Gia sư</Text>
                  <Text style={styles.strong}>{shown.tutor.displayName}</Text>
                  {verifiedLabels(shown.tutor.verificationScopes).labels.map((label) => <Text key={label} style={styles.verified}>{label}</Text>)}
                </View>
                <Text style={styles.strong}>{`${shown.priceVndSession.toLocaleString("vi-VN")} ₫`}</Text>
              </View>
              <SpecRow tone="info" items={[
                { label: "Chu kỳ", value: draft.cycleStartDate ? `${formatDate(draft.cycleStartDate).slice(0, 5)} – ${formatDate(addDays(draft.cycleStartDate, 27)).slice(0, 5)}` : "Chưa có ngày" },
                { label: `Tổng ${shown.commonSchedule.length} buổi`, value: `${(shown.priceVndSession * shown.commonSchedule.length).toLocaleString("vi-VN")} ₫`, tone: "accent" },
                { label: "Giá cơ sở", value: `${shown.tutor.rateVnd60.toLocaleString("vi-VN")} ₫ / 60p`, tone: "success" },
              ]} />
              <Text style={styles.label}>Mục tiêu</Text>
              <Text style={styles.body}>{draft.goal ?? ""}</Text>
              {shownOfferMode ? (
                <>
                  <Text style={styles.label}>Hình thức</Text>
                  <Text style={styles.body}>{labelForTeachingMode(shownOfferMode)}</Text>
                </>
              ) : null}
              <Text style={styles.label}>Học phí</Text>
              <PriceBlock
                priceVndSession={shown.priceVndSession}
                durationMinutes={draft.durationMinutes ?? 0}
                rateVnd60={shown.tutor.rateVnd60}
              />
            </>} body={<>
            {draft.frequencyPer7Days && draft.cycleStartDate ? (
              <View style={styles.sessions}>
                <Text style={styles.strong}>Lịch học trong đề nghị</Text>
                <ScheduleChips windows={shown.commonSchedule} />
                <Text style={styles.label}>{cycleText({ frequencyPer7Days: draft.frequencyPer7Days, cycleStartDate: draft.cycleStartDate })}</Text>
                <Text style={styles.label}>Lịch trong đề nghị, chưa chốt, chưa giữ chỗ.</Text>
              </View>
            ) : null}
            <View style={styles.sessions}>
              <Button variant="secondary" title={showSessions ? "Thu gọn lịch học" : `Xem đầy đủ ${shown.commonSchedule.length} buổi`} onPress={() => setShowSessions((current) => !current)} />
              {showSessions ? shown.commonSchedule.map((window) => (
                <ProposedSessionCard key={window.start} date={sessionDate(window.start)} time={sessionTime(window)} />
              )) : null}
            </View>
            </>} />
            {draft.teachingMode === "BOTH" ? (
              <View style={styles.modeSection}>
                <SectionHeading number="02" label="HÌNH THỨC CỦA LỚP" right={{ kind: "note", text: "Nhu cầu chọn cả hai" }} />
                <View style={styles.modeRow}>
                  {(
                    [
                      { key: "ONLINE", label: "Trực tuyến", enabled: allowOnline },
                      { key: "IN_PERSON", label: "Trực tiếp", enabled: allowInPerson },
                    ] as const
                  ).map((opt) => {
                    const selected = shownOfferMode === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        accessibilityRole="radio"
                        accessibilityLabel={opt.label}
                        accessibilityState={{ selected, disabled: !opt.enabled || inDoubt }}
                        disabled={!opt.enabled || inDoubt}
                        onPress={() => setChosenMode(opt.key)}
                        style={[
                          styles.modePill,
                          selected && styles.modePillSelected,
                          (!opt.enabled || inDoubt) && styles.modePillDisabled,
                        ]}
                      >
                        <Text
                          style={[
                            styles.modePillText,
                            selected && styles.modePillTextSelected,
                            (!opt.enabled || inDoubt) && styles.modePillTextDisabled,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {!allowInPerson ? (
                  <Text style={styles.locationHint}>Gia sư chỉ nhận dạy trực tuyến.</Text>
                ) : !allowOnline ? (
                  <Text style={styles.locationHint}>Gia sư chỉ nhận dạy trực tiếp.</Text>
                ) : null}
              </View>
            ) : null}
            {shownOfferMode === "IN_PERSON" ? (
              <View style={styles.locationWrap}>
                <View style={styles.locationBox}>
                  <Text style={styles.locationText}>
                    {`⌖ Học tại ${wardName}${shown.distanceKm != null ? ` · ${distanceText(shown.distanceKm)}` : ""}`}
                  </Text>
                </View>
                <Text style={styles.locationHint}>
                  Gia sư nhận đề nghị sẽ thấy tên xã/phường của con, không thấy số nhà. Địa chỉ chi tiết chỉ trao đổi sau khi chốt lớp.
                </Text>
              </View>
            ) : null}
            <Text style={styles.bodyMuted}>
              Gia sư có 48 giờ để trả lời, hoặc ít hơn nếu buổi đầu bắt đầu sớm hơn. Đề nghị chưa giữ chỗ cho tới khi gia sư chấp nhận.
            </Text>
          </>
        ) : null}
      </ScrollView>
      <StickyActionBar
        primary={
          !blocked && !termsChanged
            ? {
                title: `Gửi đề nghị cho ${candidate.tutor.displayName}`,
                busy: send.state === "sending",
                // An unknown outcome is settled by "Thử lại" with the same key, never by a second send (PH08.md).
                disabled: send.state === "unknown",
                onPress: () => setAsking(true),
              }
            : undefined
        }
        summary={
          shown && !blocked && !termsChanged
            ? {
                left: `${shown.commonSchedule.length} buổi${shownOfferMode ? ` · ${labelForTeachingMode(shownOfferMode)}` : ""}`,
                right: `${formatVnd(shown.priceVndSession)} / buổi`,
                rightTone: "accent",
              }
            : undefined
        }
      >
        {bar}
      </StickyActionBar>
      <ConfirmSheet
        visible={asking}
        title={`Gửi đề nghị cho ${candidate?.tutor.displayName ?? ""}?`}
        message="Gửi đề nghị là bạn đồng ý các điều kiện trên. Gia sư chỉ có thể chấp nhận nguyên bản hoặc từ chối."
        confirmTitle="Gửi đề nghị"
        onConfirm={submit}
        onCancel={() => setAsking(false)}
      />
    </View>
  );
}

function Sent({
  offer,
  tutorName,
  onViewOffers,
  onFindAgain,
}: {
  offer: Offer;
  tutorName: string;
  onViewOffers: () => void;
  onFindAgain: () => void;
}) {
  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content}>
        <Notice tone="success" message={`Đã gửi đề nghị cho ${tutorName}.`} />
        <Text style={styles.strong}>{`Hết hạn lúc ${formatDateTime(offer.expiresAt)} nếu gia sư chưa trả lời.`}</Text>
        <Text style={styles.bodyMuted}>
          Bạn sẽ nhận thông báo khi gia sư trả lời. Trong lúc chờ, bạn vẫn có thể gửi đề nghị cho gia sư khác từ cùng nhu cầu; lớp chỉ được chốt với một gia sư.
        </Text>
      </ScrollView>
      <StickyActionBar>
        <Button title="Xem đề nghị" onPress={onViewOffers} />
        <Button variant="secondary" title="Về danh sách gia sư" onPress={onFindAgain} />
      </StickyActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  tutorRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  tutorName: { flex: 1, gap: spacing.xs },
  verified: { ...typography.caption, color: colors.successStrong },
  fill: { flex: 1, minHeight: 0 },
  content: { gap: spacing.lg, paddingVertical: spacing.md },
  // v2 offer ticket (Figma 166:1662, #278): the terms on a paper card.
  terms: { gap: spacing.xs, padding: spacing.md, ...paperCardStyle },
  sessions: { gap: spacing.sm },
  label: { ...typography.caption, color: colors.textMuted },
  heading: { ...typography.heading, color: colors.text },
  body: { ...typography.body, color: colors.text },
  bodyMuted: { ...typography.body, color: colors.textMuted },
  strong: { ...typography.bodyStrong, color: colors.text },
  modeSection: { gap: spacing.sm },
  modeRow: { flexDirection: "row", gap: spacing.sm },
  modePill: {
    flex: 1,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  modePillSelected: {
    borderColor: colors.primary,
    borderWidth: 2,
    backgroundColor: colors.infoSurface,
  },
  modePillDisabled: {
    opacity: 0.45,
    backgroundColor: colors.surface,
  },
  modePillText: { fontFamily: fonts.semiBold, fontSize: 14, lineHeight: 20, color: colors.text },
  modePillTextSelected: { color: colors.primary },
  modePillTextDisabled: { color: colors.textMuted },
  locationWrap: { gap: spacing.xs },
  locationBox: {
    backgroundColor: colors.infoSurface,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  locationText: { ...typography.bodyStrong, color: colors.info },
  locationHint: { ...typography.caption, color: colors.textMuted },
});
