// PH06 Kết quả và so sánh gia sư (UC05, FR-09–FR-14, BR01, BR03, CR-017). Thiết kế: docs/design/ui/screens/PH06.md
import { formatVnd } from "@tutorbridge/shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { AvatarBadge, FilterChips, PaperSheet, SectionHeading } from "@/features/home/components/v2Primitives";
import { useNeed, type Need, type NeedRevision } from "@/features/needs/api";
import { useStudents } from "@/features/students/api";
import {
  CANDIDATE_HISTORY_LABELS,
  labelForTeachingMode,
  type TeachingMode,
} from "@/shared/cr017Labels";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { DayChipRow } from "@/shared/ui/DayChipRow";
import { Notice } from "@/shared/ui/Notice";
import { paperCardStyle } from "@/shared/ui/PaperCard";
import { QueryScreen, type QueryState } from "@/shared/ui/QueryScreen";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { TimeSlotChip } from "@/shared/ui/TimeSlotChip";
import { VerificationLabel } from "@/shared/ui/VerificationLabel";
import { colors, fonts, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import { useCreateMatchingRun, useHideTutorForNeed, type Candidate } from "../api";
import { ChildOfNeed } from "../components/ChildOfNeed";
import {
  commonScheduleText,
  formatDistanceKm,
  reasonSourceTag,
  sessionDate,
  sessionTime,
  shownReasons,
  verifiedText,
} from "../text";

type Child = { id: string; displayName: string; grade: number };
type Props = {
  needId: string;
  onBack: () => void;
  /** "Sửa nhu cầu" when no tutor fits: PH04 of this need. */
  onEdit: (needId: string) => void;
  /** "Xem chi tiết": PH07 of this candidate of this run. */
  onOpenTutor: (tutorId: string, runId: string) => void;
  /** Another child chosen in the switcher: the need is this child's, so the screen is left (as CL02). */
  onOtherChild: () => void;
  onManageStudents: () => void;
  /** The clock, so a test can pass a run's expiry. */
  now?: () => Date;
  /** The parent already chose "Tìm gia sư" to enter this route; CR-017 defaults to AI mode "S". */
  startOnOpen?: boolean;
};

/**
 * Runs matching S (AI) by default for the confirmed need on screen, polling 409 EMBEDDING_PENDING
 * with the same Idempotency-Key and offering explicit fallback B if AI is unavailable or timed out
 * (INV-38). Never shows percentages or numeric scores (INV-37, PH06.md).
 */
export function MatchesScreen({
  needId,
  onBack,
  onEdit,
  onOpenTutor,
  onOtherChild,
  onManageStudents,
  startOnOpen = false,
  now = () => new Date(),
}: Props) {
  const need = useNeed(needId);
  const students = useStudents();
  const errors = [need.error, students.error].filter((error) => error !== null);
  const query: QueryState<{ need: NeedRevision; students: Child[] }> = {
    isPending: errors.length === 0 && (need.isPending || students.isPending),
    isError: errors.length > 0,
    error: errors[0] ?? null,
    data: need.data && students.data ? { need: need.data, students: students.data.pages.flatMap((page) => page.items) } : undefined,
    refetch: () => Promise.all([need.refetch(), students.refetch()]),
  };
  return (
    <QueryScreen title="Tìm gia sư phù hợp" padded={false} header={<></>} onBack={onBack} query={query}>
      {(loaded) => (
        <Matches
          key={needId}
          startOnOpen={startOnOpen}
          revision={loaded.need}
          students={loaded.students}
          onReload={async () => {
            await need.refetch();
          }}
          onBack={onBack}
          onEdit={onEdit}
          onOpenTutor={onOpenTutor}
          onOtherChild={onOtherChild}
          onManageStudents={onManageStudents}
          now={now}
        />
      )}
    </QueryScreen>
  );
}

function Matches({
  revision,
  students,
  onReload,
  onBack,
  onEdit,
  onOpenTutor,
  onOtherChild,
  onManageStudents,
  now,
  startOnOpen,
}: {
  revision: NeedRevision;
  students: Child[];
  onReload: () => Promise<void>;
} & Omit<Props, "needId" | "now"> & { now: () => Date }) {
  const run = useCreateMatchingRun();
  const hideTutor = useHideTutorForNeed();
  const [sort, setSort] = useState<"all" | "price" | "experience">("all");
  const [lastMode, setLastMode] = useState<"S" | "B">("S");
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [hidingTutorId, setHidingTutorId] = useState<string | null>(null);
  const need = revision.data;
  const child = students.find((student) => student.id === need.studentId) ?? null;
  // The terms of the version searched, kept with its run: a later version of the need (read again on focus)
  // must not change the duration or the conditions shown next to the old run's prices (Codex, #274).
  const [searched, setSearched] = useState<Need["draft"] | null>(null);
  const result = run.state === "confirmed" ? run.result : undefined;
  const expired = useExpired(result?.expiresAt, now);

  const searchS = () => {
    setLastMode("S");
    run.reset();
    setSearched(need.draft);
    setHiddenIds([]);
    void run.submit({ needId: need.id, needVersionId: need.versionId, etag: revision.etag, mode: "S" });
  };
  const searchB = () => {
    setLastMode("B");
    run.reset();
    setSearched(need.draft);
    setHiddenIds([]);
    void run.submit({
      needId: need.id,
      needVersionId: need.versionId,
      etag: revision.etag,
      mode: "B",
      fallbackExplicitlyChosen: true,
    });
  };
  const retryCurrentSearch = () => (lastMode === "B" ? searchB() : searchS());

  const handleHideTutor = async (tutorId: string) => {
    setHidingTutorId(tutorId);
    try {
      const done = await hideTutor.submit({ needId: need.id, tutorId });
      if (done === true) {
        setHiddenIds((prev) => (prev.includes(tutorId) ? prev : [...prev, tutorId]));
      }
    } finally {
      setHidingTutorId(null);
    }
  };

  const started = useRef(false);
  useEffect(() => {
    if (!startOnOpen || started.current || need.status !== "CONFIRMED") return;
    started.current = true;
    searchS();
  });

  // 412 (another revision) or 409 NEED_VERSION_CHANGED: the need changed since it loaded (INV-23).
  const stale =
    run.state === "failed" && (run.error?.kind === "stale" || run.error?.code === "NEED_VERSION_CHANGED");
  const reload = async () => {
    await onReload();
    run.reset();
  };

  const header = (
    <BrandHeader
      variant="bar"
      right={
        <ChildOfNeed
          students={students}
          childId={need.studentId}
          onOtherChild={onOtherChild}
          onManageStudents={onManageStudents}
        />
      }
    />
  );

  if (need.status !== "CONFIRMED") {
    return (
      <Body header={header}>
        {need.status === "DRAFT" ? <Notice tone="warning" message="Chưa thể tìm gia sư từ bản nháp." /> : null}
      </Body>
    );
  }

  if (run.state === "sending") {
    if (run.embeddingState === "waiting") {
      return (
        <Body header={header}>
          <View style={styles.stateCard} accessibilityLiveRegion="polite">
            <ActivityIndicator accessibilityLabel="Đang chuẩn bị gợi ý" size="large" color={colors.primary} />
            <Text style={styles.stateTitle}>Đang chuẩn bị gợi ý</Text>
            <Text style={styles.stateBody}>
              Hệ thống đang đọc nhu cầu của con để gợi ý gia sư. Màn này tự thử lại, bạn không cần làm gì.
            </Text>
            <Text style={styles.stateHint}>
              {`Thử lại sau ${run.retryAfterSeconds ?? 3} giây`}
            </Text>
          </View>
        </Body>
      );
    }
    return (
      <Body header={header}>
        <View style={styles.loading} accessibilityLiveRegion="polite">
          <ActivityIndicator accessibilityLabel="Đang tìm gia sư phù hợp" size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Đang tìm gia sư phù hợp…</Text>
        </View>
      </Body>
    );
  }

  const aiUnavailable =
    run.embeddingTimedOut ||
    (result?.status === "FAILED" && result.mode === "S") ||
    (run.state === "failed" && !stale && lastMode === "S" && run.error?.code === "AI_RANKING_UNAVAILABLE");

  if (aiUnavailable) {
    return (
      <Body header={header}>
        <View style={styles.stateCard}>
          <Text style={styles.stateTitleLeft}>Chưa gợi ý bằng AI được</Text>
          <Text style={styles.stateBodyLeft}>
            Bạn có thể xem danh sách xếp theo kinh nghiệm và lịch khớp. Danh sách này không dùng AI.
          </Text>
          <Button
            variant="secondary"
            fullWidth
            title="Xem danh sách không dùng AI ›"
            onPress={searchB}
          />
          <Text style={styles.stateHintLeft}>Gợi ý bằng AI vẫn có thể thử lại sau.</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Thử lại gợi ý bằng AI"
            onPress={searchS}
            style={styles.link}
          >
            <Text style={styles.linkText}>Thử lại gợi ý AI</Text>
          </Pressable>
        </View>
      </Body>
    );
  }

  // A run the server could not rank in mode B, or a refusal other than a changed need or AI unavailable.
  if ((run.state === "failed" && !stale) || result?.status === "FAILED") {
    return (
      <Body header={header}>
        <Notice
          tone="danger"
          message="Không tìm được lúc này. Nhu cầu của bạn vẫn được giữ."
          action={<Button variant="secondary" title="Thử lại" onPress={retryCurrentSearch} />}
        />
      </Body>
    );
  }

  if (result) {
    const terms = searched ?? need.draft;
    const needMode: TeachingMode = terms.teachingMode ?? "ONLINE";
    const isDirectOrBoth = needMode === "IN_PERSON" || needMode === "BOTH";
    const visibleCandidates = result.candidates.filter((c) => !hiddenIds.includes(c.tutor.tutorId));
    const pinned = visibleCandidates.filter((c) => c.pinnedPrevious === true);
    const ranked = visibleCandidates.filter((c) => !c.pinnedPrevious);
    const sortedRanked = [...ranked].sort((a, b) =>
      sort === "price"
        ? a.priceVndSession - b.priceVndSession
        : sort === "experience"
          ? b.tutor.experienceMonths - a.tutor.experienceMonths
          : a.rank - b.rank,
    );

    // The need moved on (edited and confirmed again) after this run, or the run expired: its results are kept
    // for reference only, with or without tutors, and the one action is a new search (Codex, #274).
    const oldVersion = result.needVersionId !== need.versionId;
    const muted = oldVersion || expired;
    const mutedNotice = oldVersion ? (
      <Notice
        tone="warning"
        message="Đây là kết quả của bản nhu cầu cũ, chỉ để đối chiếu. Tìm lại từ bản đang hiệu lực để gửi đề nghị."
      />
    ) : expired ? (
      <Notice tone="warning" message="Kết quả này đã cũ. Tìm lại để có danh sách theo giá và lịch hiện tại." />
    ) : null;
    const searchAgain = muted ? (
      <StickyActionBar>
        <Button title={oldVersion ? "Tìm từ bản mới" : "Tìm lại"} onPress={retryCurrentSearch} />
      </StickyActionBar>
    ) : null;

    if (visibleCandidates.length === 0) {
      const allHidden = result.candidates.length > 0;
      return (
        <Body
          header={header}
          bar={
            searchAgain ?? (
              <StickyActionBar>
                <Button title="Sửa nhu cầu" onPress={() => onEdit(need.id)} />
                <Button variant="secondary" title={allHidden ? "Tìm lại" : "Tìm lại sau"} onPress={allHidden ? retryCurrentSearch : onBack} />
              </StickyActionBar>
            )
          }
        >
          {mutedNotice ?? (
            <Text style={styles.heading}>
              {allHidden ? "Bạn đã ẩn hết gia sư trong lượt này." : "Chưa có gia sư đáp ứng đủ điều kiện."}
            </Text>
          )}
          <Text style={styles.body}>Đã kiểm các điều kiện sau với mọi gia sư đang nhận lớp:</Text>
          <Text style={styles.bodyMuted}>{`• Phạm vi Toán 8, đại số, ${labelForTeachingMode(needMode).toLowerCase()}`}</Text>
          <Text style={styles.bodyMuted}>{`• Giá một buổi ${terms.durationMinutes} phút không vượt ${vnd(terms.budgetVndSession)}`}</Text>
          <Text style={styles.bodyMuted}>{`• Rảnh đủ ${terms.frequencyPer7Days} buổi mỗi tuần trong cả 28 ngày, trùng giờ rảnh của con`}</Text>
          <Text style={styles.bodyMuted}>• Hồ sơ đã được xác minh</Text>
          {muted ? null : (
            <Text style={styles.body}>Bạn có thể nới ngân sách, thêm giờ rảnh hoặc giảm số buổi. Sửa sẽ tạo bản nhu cầu mới.</Text>
          )}
        </Body>
      );
    }

    return (
      <Body header={header} bar={searchAgain}>
        {ranked.length > 0 ? (
          <FilterChips
            options={[
              { key: "all", label: `Tất cả (${ranked.length})` },
              { key: "price", label: "Giá thấp → cao" },
              { key: "experience", label: "Có kinh nghiệm" },
            ]}
            value={sort}
            onChange={setSort}
          />
        ) : null}

        {result.mode === "S" ? (
          <View style={styles.modeBannerS}>
            <Text style={styles.modeBannerTextS}>Gợi ý bằng AI theo nhu cầu đã xác nhận</Text>
            <Text style={styles.modeBannerRightS}>{labelForTeachingMode(needMode)}</Text>
          </View>
        ) : (
          <View style={styles.modeBannerB}>
            <Text style={styles.modeBannerTextB}>Không dùng AI · Xếp theo kinh nghiệm và lịch khớp</Text>
          </View>
        )}

        {hideTutor.state === "failed" || hideTutor.state === "unknown" ? (
          <CommandStatus command={hideTutor} confirmedMessage="" />
        ) : null}
        {mutedNotice}

        {pinned.length > 0 ? (
          <>
            <SectionHeading label="HỌC TIẾP VỚI GIA SƯ CŨ" right={{ kind: "note", text: "Không xếp hạng" }} />
            {pinned.map((candidate) => (
              <TutorCard
                key={candidate.tutor.tutorId}
                candidate={candidate}
                childName={child?.displayName ?? null}
                durationMinutes={terms.durationMinutes ?? 0}
                budgetVndSession={terms.budgetVndSession}
                showDistance={isDirectOrBoth}
                muted={muted}
                pinned
                hiding={hidingTutorId === candidate.tutor.tutorId}
                onHide={() => void handleHideTutor(candidate.tutor.tutorId)}
                onOpen={() => onOpenTutor(candidate.tutor.tutorId, result.id)}
              />
            ))}
          </>
        ) : null}

        {sortedRanked.length > 0 ? (
          <>
            <SectionHeading
              label={child ? `GỢI Ý CHO ${child.displayName.toLocaleUpperCase("vi")}` : "GỢI Ý GIA SƯ"}
              right={{ kind: "note", text: `${sortedRanked.length} gia sư` }}
            />
            {sortedRanked.map((candidate) => (
              <TutorCard
                key={candidate.tutor.tutorId}
                candidate={candidate}
                childName={child?.displayName ?? null}
                durationMinutes={terms.durationMinutes ?? 0}
                budgetVndSession={terms.budgetVndSession}
                showDistance={isDirectOrBoth}
                muted={muted}
                pinned={false}
                hiding={hidingTutorId === candidate.tutor.tutorId}
                onHide={() => void handleHideTutor(candidate.tutor.tutorId)}
                onOpen={() => onOpenTutor(candidate.tutor.tutorId, result.id)}
              />
            ))}
          </>
        ) : null}
      </Body>
    );
  }

  return (
    <Body
      header={header}
      bar={
        <StickyActionBar>
          {stale ? (
            <Notice
              tone="warning"
              message="Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại."
              action={<Button variant="secondary" title="Tải lại" onPress={() => void reload()} />}
            />
          ) : (
            <CommandStatus command={run} confirmedMessage="" />
          )}
          <Button
            title="Tìm gia sư bằng AI"
            disabled={stale || run.state === "unknown"}
            onPress={searchS}
          />
          <Button
            variant="secondary"
            title="Xem danh sách không dùng AI ›"
            disabled={stale || run.state === "unknown"}
            onPress={searchB}
          />
        </StickyActionBar>
      }
    >
      <Text style={styles.heading}>{`Tìm gia sư cho nhu cầu "${need.draft.goal ?? ""}"`}</Text>
      <Text style={styles.body}>
        Hệ thống gợi ý tối đa 5 gia sư đáp ứng đủ điều kiện: đúng phạm vi, hình thức và vùng dạy, giá một buổi trong ngân sách, rảnh đủ cả chu kỳ 28 ngày và hồ sơ đã được xác minh.
      </Text>
      <Text style={styles.bodyMuted}>
        Gợi ý chưa giữ chỗ. Lớp chỉ được chốt khi gia sư chấp nhận đề nghị.
      </Text>
    </Body>
  );
}

/** The switcher on top, the scrolling content, then the bar, as every PH06 frame lays them out. */
function Body({ header, bar, children }: { header: ReactNode; bar?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.fill}>
      {header}
      <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.heading}>
          Tìm gia sư phù hợp
        </Text>
        {children}
      </ScrollView>
      {bar}
    </View>
  );
}

/** Figma "TutorCard" (CR-017 242:511): never shows percentages or numeric scores (INV-37). */
function TutorCard({
  candidate,
  childName,
  durationMinutes,
  budgetVndSession,
  showDistance,
  muted,
  pinned,
  hiding,
  onHide,
  onOpen,
}: {
  candidate: Candidate;
  childName: string | null;
  durationMinutes: number;
  budgetVndSession?: number;
  showDistance: boolean;
  muted: boolean;
  pinned: boolean;
  hiding: boolean;
  onHide: () => void;
  onOpen: () => void;
}) {
  const { tutor } = candidate;
  const verified = verifiedText(tutor.verificationScopes);
  const reasons = shownReasons(candidate.reasons);
  const [showAllReasons, setShowAllReasons] = useState(false);
  const distanceLabel =
    showDistance && candidate.distanceKm !== null && candidate.distanceKm !== undefined
      ? `⌖ khoảng ${formatDistanceKm(candidate.distanceKm)} km (ước lượng)`
      : null;

  return (
    <View style={[styles.card, pinned && styles.cardPinned, muted ? styles.cardMuted : null]}>
      <View style={styles.cardHeader}>
        <AvatarBadge name={tutor.displayName} size={44} tone="info" />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={styles.name} numberOfLines={2}>
            {tutor.displayName}
          </Text>
          <Text
            style={styles.match}
            accessibilityLabel={`${verified ?? "Chưa có thông tin xác minh"}. Kinh nghiệm ${tutor.experienceMonths} tháng (tự khai)`}
          >
            {`${verified ? "✓ " : ""}Toán 8 · ${tutor.experienceMonths} thg (tự khai)`}
          </Text>
          {distanceLabel ? <Text style={styles.distanceText}>{distanceLabel}</Text> : null}
          {!pinned && candidate.history === "SIBLING" ? (
            <View style={styles.siblingBadge}>
              <Text style={styles.siblingBadgeText}>{CANDIDATE_HISTORY_LABELS.SIBLING}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={styles.price}>{vnd(candidate.priceVndSession)}</Text>
          <Text style={styles.caption}>{`/ buổi ${durationMinutes}p`}</Text>
        </View>
      </View>

      {pinned ? (
        <View style={styles.pinnedBox}>
          <Text style={styles.pinnedText}>
            {candidate.reasons[0] ?? (childName ? `Đã dạy ${childName} trước đây` : "Gia sư cũ của con")}
          </Text>
        </View>
      ) : (
        <PaperSheet style={styles.whyBox}>
          <Text style={styles.whyTitle}>Vì sao gợi ý</Text>
          {candidate.reasons.length === 0 ? (
            <Text style={styles.cardBody}>{tutor.description || "Đáp ứng đủ điều kiện nhu cầu."}</Text>
          ) : (
            <>
              {(showAllReasons ? candidate.reasons : reasons.lines).map((line, index) => {
                const source = reasonSourceTag(line, tutor.verifiedKinds);
                return (
                  <View key={index} style={styles.reasonRow}>
                    <Text style={styles.reasonText}>{`• ${line}`}</Text>
                    {source === "verified" ? (
                      <View style={styles.badgeVerified}>
                        <Text style={styles.badgeVerifiedText}>đã xác minh</Text>
                      </View>
                    ) : source === "self" ? (
                      <View style={styles.badgeSelf}>
                        <Text style={styles.badgeSelfText}>tự khai</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
              {reasons.more && !showAllReasons ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xem thêm lý do gợi ý ${tutor.displayName}`}
                  hitSlop={10}
                  onPress={() => setShowAllReasons(true)}
                  style={styles.moreBtn}
                >
                  <Text style={styles.moreText}>{reasons.more}</Text>
                </Pressable>
              ) : null}
            </>
          )}
          {showAllReasons && verified ? <VerificationLabel kind="verified" text={verified} /> : null}
        </PaperSheet>
      )}

      <View style={styles.scheduleRow}>
        <View style={styles.timeChips}>
          {[...new Set(candidate.commonSchedule.map(sessionTime))].map((time) => (
            <TimeSlotChip key={time} variant="tag" label={time} />
          ))}
          <Text style={styles.match}>{`Khớp đủ ${candidate.commonSchedule.length} buổi`}</Text>
        </View>
        <DayChipRow
          size="xs"
          readOnlyTone="muted"
          days={(["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const).map((key) => ({
            key,
            state: candidate.commonSchedule.some((window) => sessionDate(window.start).weekday === key)
              ? "selected"
              : "idle",
          }))}
        />
      </View>

      <Text style={styles.caption}>
        {`${commonScheduleText(candidate.commonSchedule)} · ${vnd(tutor.rateVnd60)}/60p · Trong trần ${vnd(budgetVndSession)}`}
      </Text>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ẩn gia sư ${tutor.displayName}`}
          accessibilityState={{ disabled: hiding }}
          disabled={hiding}
          onPress={onHide}
          style={styles.hideLink}
        >
          <Text style={[styles.hideLinkText, hiding && styles.hideLinkDisabled]}>
            {hiding ? "Đang ẩn…" : "Ẩn gia sư này"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Xem chi tiết ${tutor.displayName}`}
          onPress={onOpen}
          style={styles.profilePill}
        >
          <Text style={styles.profilePillText}>Xem hồ sơ →</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** True once the run's `expiresAt` has passed, and flips on time while the screen stays open. */
function useExpired(expiresAt: string | undefined, now: () => Date): boolean {
  const [, tick] = useState(0);
  const left = expiresAt ? new Date(expiresAt).getTime() - now().getTime() : null;
  useEffect(() => {
    if (left === null || left <= 0) return;
    // setTimeout holds at most about 24.8 days; a run lives far less.
    const timer = setTimeout(() => tick((n) => n + 1), Math.min(left, 2_000_000_000));
    return () => clearTimeout(timer);
  }, [left]);
  return left !== null && left <= 0;
}

const vnd = (amount: number | undefined) => (amount === undefined ? "" : formatVnd(amount));

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  content: { gap: spacing.section, padding: spacing.md },
  loading: { alignItems: "center", gap: spacing.md, paddingVertical: spacing.xl },
  loadingText: { ...typography.body, color: colors.textMuted, textAlign: "center" },
  stateCard: {
    ...paperCardStyle,
    padding: spacing.md,
    gap: spacing.sm,
    alignItems: "center",
  },
  stateTitle: { ...typography.heading, color: colors.text, textAlign: "center" },
  stateBody: { ...typography.body, color: colors.textMuted, textAlign: "center" },
  stateHint: { ...typography.caption, color: colors.textMuted, textAlign: "center" },
  stateTitleLeft: { ...typography.heading, color: colors.text, alignSelf: "flex-start" },
  stateBodyLeft: { ...typography.body, color: colors.textMuted, alignSelf: "flex-start" },
  stateHintLeft: { ...typography.caption, color: colors.textMuted, alignSelf: "flex-start" },
  heading: { ...typography.heading, fontSize: 22, color: colors.text },
  modeBannerS: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.successBorder,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: 12,
  },
  modeBannerTextS: { ...typography.caption, fontFamily: fonts.semiBold, color: colors.successStrong, flex: 1 },
  modeBannerRightS: { ...typography.caption, fontFamily: fonts.bold, color: colors.successStrong },
  modeBannerB: {
    backgroundColor: "#F2ECE1",
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: 12,
  },
  modeBannerTextB: { ...typography.caption, fontFamily: fonts.semiBold, color: colors.textMuted },
  price: { ...typography.heading, fontSize: 17.5, color: colors.primary },
  match: { ...typography.meta, color: colors.successStrong },
  distanceText: { ...typography.caption, color: colors.textMuted },
  siblingBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.infoSurface,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radius.xs,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  siblingBadgeText: { ...typography.micro, color: colors.secondaryText },
  pinnedBox: {
    backgroundColor: colors.infoSurface,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: 10,
  },
  pinnedText: { ...typography.caption, fontFamily: fonts.semiBold, color: colors.secondaryText },
  whyBox: {
    backgroundColor: colors.paperNote,
    borderColor: colors.paperNoteBorder,
    padding: 10,
    gap: 6,
  },
  whyTitle: { ...typography.caption, fontFamily: fonts.bold, color: colors.primary },
  reasonRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  reasonText: { ...typography.caption, color: colors.text, flex: 1 },
  badgeVerified: {
    backgroundColor: "#E8F5EC",
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeVerifiedText: { fontFamily: fonts.semiBold, fontSize: 10, lineHeight: 14, color: "#2B7A4B" },
  badgeSelf: {
    backgroundColor: "#F2ECE1",
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeSelfText: { fontFamily: fonts.semiBold, fontSize: 10, lineHeight: 14, color: colors.textMuted },
  moreBtn: { minHeight: 28, justifyContent: "center", alignSelf: "flex-start" },
  moreText: { ...typography.caption, color: colors.primary },
  cardBody: { ...typography.buttonSm, fontSize: 11.5, color: colors.text },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  scheduleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  timeChips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs },
  body: { ...typography.body, color: colors.text },
  bodyMuted: { ...typography.body, color: colors.textMuted },
  caption: { ...typography.caption, color: colors.textMuted },
  card: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
    ...paperCardStyle,
  },
  cardPinned: {
    borderColor: "#CFDDEC",
    borderWidth: 1.5,
  },
  cardMuted: { backgroundColor: colors.surface, boxShadow: "none" },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  name: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  hideLink: { minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center" },
  hideLinkText: { ...typography.caption, color: colors.textMuted },
  hideLinkDisabled: { opacity: 0.6 },
  profilePill: {
    minHeight: minTouchSize,
    minWidth: minTouchSize,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.infoSurface,
    borderWidth: 1,
    borderColor: colors.infoBorder,
  },
  profilePillText: { ...typography.label, color: colors.secondaryText },
  link: { minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center" },
  linkText: { ...typography.label, color: colors.primary },
});
