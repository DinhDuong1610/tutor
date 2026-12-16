// GS04 Lịch rảnh và ngoại lệ (UC07, FR-08, BR04, OP-26). Thiết kế: docs/design/ui/screens/GS04.md
// PR 1 of #69: no "đã có buổi" chip (#69 Q1) and no "Ngoại lệ" section (#69 Q2) yet. Đính approved leaving
// both to a later PR on the #263 review (28/11/2026); Q1 and Q2 stay open for that PR.
import { useEffect, useRef, useState } from "react";
import { formatDate } from "@tutorbridge/shared";
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { WeekAvailability } from "@/features/calendar/components/WeekAvailability";
import { readWeek, vietnamDate, type WeekPattern } from "@/features/calendar/weekly";
import { Button } from "@/shared/ui/Button";
import { useConfirmTutorAvailability } from "@/shared/api/tutorAvailability";
import { TutorHeaderChip } from "@/features/tutor-profile/components/TutorHeaderChip";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useReplaceTutorCalendar, useTutorCalendar, type CalendarRevision } from "../api";
import { applyRange, draftCount, freeCount, limitNotice, sameWeek, weeklySummary, windowsToSave } from "../plan";

type Props = {
  onBack: () => void;
  /** The clock, so a test can fix "today"; the 56 days of OP-26 start on today's date in Vietnam. */
  now?: () => Date;
};

type Step = "edit" | "review";

function daysBetweenYmd(earlierYmd: string, laterYmd: string): number {
  const diff = Date.parse(`${laterYmd}T00:00:00Z`) - Date.parse(`${earlierYmd}T00:00:00Z`);
  return Math.max(0, Math.round(diff / 86_400_000));
}

function readConfirmedAt(data: CalendarRevision["data"] | null | undefined): string | null {
  if (!data || typeof data !== "object") return null;
  const candidate = data.confirmedAt;
  return typeof candidate === "string" && candidate.trim().length > 0 ? candidate : null;
}

/**
 * Loading, lost access and the end of the session come from QueryScreen. The screen edits the weekly pattern
 * read from the stored calendar, reviews it, and replaces the calendar against the ETag it was read with; a
 * stale ETag (412) is never merged on the device (INV-23): "Tải lại" reads the newest calendar and keeps the
 * pattern being edited.
 */
export function TutorCalendarScreen({ onBack, now = () => new Date() }: Props) {
  const query = useTutorCalendar();
  const [step, setStep] = useState<Step>("edit");
  const [reviewRequest, setReviewRequest] = useState(0);
  const review = step === "review";
  const previewStart = now();
  const previewRange = `${formatDate(previewStart)} – ${formatDate(new Date(previewStart.getTime() + 27 * 86_400_000))}`;
  return (
    <QueryScreen
      title={review ? "Xem lại lịch rảnh" : "Lịch rảnh"}
      onBack={review ? () => setStep("edit") : onBack}
      query={query}
      header={review ? undefined : <View style={styles.brand}><BrandHeader variant="editorial" title="Lịch rảnh 28 ngày" titleSize={22} eyebrow={`Chu kỳ ${previewRange} (Giờ VN)`} right={<TutorHeaderChip />} action={<Button singleLine title="Lưu lịch" size="sm" disabled={query.isPending || query.isError} onPress={() => setReviewRequest((value) => value + 1)} />} /></View>}
    >
      {(loaded) => <CalendarEditor latest={loaded} onReload={query.refetch} step={step} onStep={setStep} now={now} reviewRequest={reviewRequest} onBack={onBack} />}
    </QueryScreen>
  );
}

function CalendarEditor({
  latest,
  onReload,
  step,
  onStep,
  now,
  reviewRequest,
  onBack,
}: {
  /** The query's newest answer, every render; `null` before the first save. */
  latest: CalendarRevision | null;
  onReload: () => Promise<{ isSuccess: boolean; data?: CalendarRevision | null }>;
  step: Step;
  onStep: (step: Step) => void;
  now: () => Date;
  reviewRequest: number;
  onBack: () => void;
}) {
  // Read on every render, so a screen left open past midnight moves its 56 days with the date.
  const today = vietnamDate(now());
  // The revision the screen was filled from, as GS02: a background refetch must not move the ETag under what
  // the tutor is editing. It moves to the server's answer after a save, or to the newest one on "Tải lại".
  const [base, setBase] = useState<CalendarRevision | null>(latest);
  const [seenEtag, setSeenEtag] = useState<string | null>(latest?.etag ?? null);
  const [seenConfirmedAt, setSeenConfirmedAt] = useState<string | null>(readConfirmedAt(latest?.data ?? null));
  const stored = base?.data.windows ?? [];
  const read = readWeek(stored, today);
  const [value, setValue] = useState<WeekPattern>(read.available);
  const save = useReplaceTutorCalendar();
  const confirmAvailability = useConfirmTutorAvailability();
  const [confirmedAtOverride, setConfirmedAtOverride] = useState<string | null>(null);

  const hasChanges = !sameWeek(value, read.available);
  const newestEtag = latest?.etag ?? null;
  const newestConfirmedAt = readConfirmedAt(latest?.data ?? null);
  if (newestEtag !== seenEtag) {
    setSeenEtag(newestEtag);
    setSeenConfirmedAt(newestConfirmedAt);
    if (
      latest &&
      latest.data.version >= (base?.data.version ?? 0) &&
      !hasChanges &&
      save.state !== "sending" &&
      save.state !== "unknown"
    ) {
      setBase(latest);
      setValue(readWeek(latest.data.windows, today).available);
      setConfirmedAtOverride(null);
    }
  } else if (newestConfirmedAt !== seenConfirmedAt) {
    setSeenConfirmedAt(newestConfirmedAt);
    if (latest && base && latest.etag === base.etag) {
      setBase({ ...base, data: { ...base.data, confirmedAt: latest.data.confirmedAt } });
      setConfirmedAtOverride(null);
    }
  }

  const windows = windowsToSave(value, read.preferred, stored, today);
  const limit = limitNotice(windows.length);
  const drafts = draftCount(value, read.available);
  const stale = save.state === "failed" && save.error?.kind === "stale";
  const keptBlocked = windows.some((w) => w.kind === "BLOCKED");
  const handledReview = useRef(reviewRequest);
  useEffect(() => {
    if (handledReview.current === reviewRequest) return;
    handledReview.current = reviewRequest;
    if (hasChanges && !limit?.blocks && save.state !== "sending" && save.state !== "unknown") {
      save.reset();
      onStep("review");
    }
  }, [reviewRequest, hasChanges, limit?.blocks, save, onStep]);

  // Only the server's answer moves the base and its ETag, also when it comes from the retry after an unknown
  // outcome; the screen then shows the saved calendar.
  const applySaved = (saved: CalendarRevision | undefined) => {
    if (!saved) return;
    setBase(saved);
    setSeenEtag(saved.etag);
    setSeenConfirmedAt(readConfirmedAt(saved.data));
    setValue(readWeek(saved.data.windows, today).available);
    setConfirmedAtOverride(null);
    confirmAvailability.reset();
    onStep("edit");
  };
  // Spread again from the date at the press: the server takes windows from the start of today only, so the
  // windows of a render before midnight would be refused. A retry still resends the first body (INV-20).
  const confirm = async () => {
    const day = vietnamDate(now());
    const sent = windowsToSave(value, readWeek(stored, day).preferred, stored, day);
    applySaved(await save.submit({ etag: base?.etag ?? null, windows: sent }));
  };
  const command = { ...save, retry: async () => applySaved(await save.retry()) };
  const handleConfirmAvailability = async () => {
    const result = await confirmAvailability.submit(undefined);
    if (result?.confirmedAt) {
      setConfirmedAtOverride(result.confirmedAt);
    }
  };
  const handleRetryConfirmAvailability = async () => {
    const result = await confirmAvailability.retry();
    if (result?.confirmedAt) {
      setConfirmedAtOverride(result.confirmedAt);
    }
  };
  // The pattern being edited is kept: only the base and its ETag move to the newest calendar (`04`, bản cũ).
  const reload = async () => {
    const result = await onReload();
    if (result.isSuccess && result.data !== undefined) {
      setBase(result.data);
      setSeenEtag(result.data?.etag ?? null);
      setSeenConfirmedAt(readConfirmedAt(result.data?.data ?? null));
      setConfirmedAtOverride(null);
      save.reset();
      confirmAvailability.reset();
      onStep("edit");
    }
  };
  const discard = () => {
    setValue(read.available);
    save.reset();
  };

  const staleNotice = stale ? (
    <Notice
      tone="warning"
      message="Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại."
      action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void reload()} />}
    />
  ) : null;

  if (step === "review") {
    const busy = save.state === "sending";
    return (
      <View style={styles.fill}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* v2 (Figma 90:580, #278): the summary to confirm on one paper card. */}
          <PaperCard>
            <Text accessibilityRole="header" style={styles.heading}>
              {applyRange(today)}
            </Text>
            <Text style={styles.body}>{weeklySummary(value)}</Text>
            <Text style={styles.muted}>{`Tổng ${freeCount(windows)} khoảng rảnh trong 8 tuần (tối đa 200).`}</Text>
          </PaperCard>
          {freeCount(windows) === 0 ? (
            // Confirming a calendar with no free time: wording approved by Đính on 03/12/2026 (#69).
            <Notice tone="warning" message="Sau khi xác nhận, phụ huynh sẽ không tìm thấy bạn cho tới khi bạn thêm lịch rảnh." />
          ) : null}
          <Notice tone="info" message="Buổi đã đặt giữ nguyên. Lịch rảnh mới chỉ dùng cho đề nghị mới." />
        </ScrollView>
        <StickyActionBar>
          {staleNotice ?? <CommandStatus command={command} confirmedMessage="" />}
          <Button singleLine
            title="Xác nhận lịch rảnh"
            busy={busy}
            disabled={stale || save.state === "unknown"}
            onPress={() => void confirm()}
          />
          <Button singleLine variant="secondary" title="Sửa tiếp" disabled={busy || save.state === "unknown"} onPress={() => onStep("edit")} />
        </StickyActionBar>
      </View>
    );
  }

  // No free time stored: the first visit, or a calendar whose free time was all removed. Either way parents do
  // not find the tutor, as the approved empty notice says.
  const noFreeTime = freeCount(stored) === 0;
  const lastConfirmedAt = confirmedAtOverride ?? readConfirmedAt(base?.data ?? null);
  const confirmedDaysAgo = lastConfirmedAt
    ? daysBetweenYmd(vietnamDate(new Date(lastConfirmedAt)), today)
    : null;
  const expiryWarning = confirmedDaysAgo !== null && confirmedDaysAgo > 23;

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {staleNotice}
        {save.state === "confirmed" && !hasChanges && !noFreeTime ? (
          <Notice tone="success" message="Đã xác nhận lịch rảnh. Phụ huynh tìm gia sư sẽ thấy các giờ này." />
        ) : null}
        {base !== null ? (
          <PaperCard style={styles.confirmCard}>
            <Text accessibilityRole="header" style={styles.heading}>Lịch còn đúng không?</Text>
            <Text
              style={[
                styles.confirmDate,
                lastConfirmedAt
                  ? expiryWarning
                    ? styles.confirmDateWarn
                    : styles.confirmDateOk
                  : styles.confirmDateUnknown,
              ]}
            >
              {lastConfirmedAt
                ? `Xác nhận lần cuối: ${formatDate(lastConfirmedAt)} · ${
                    confirmedDaysAgo === 0 ? "Hôm nay" : `${confirmedDaysAgo} ngày trước`
                  }`
                : "Chưa rõ ngày xác nhận cuối."}
            </Text>
            {confirmAvailability.state === "confirmed" ? (
              <Notice tone="success" message="Đã xác nhận lịch." />
            ) : !stale ? (
              <CommandStatus
                command={{ ...confirmAvailability, retry: handleRetryConfirmAvailability }}
                confirmedMessage=""
              />
            ) : null}
            <Button
              singleLine
              fullWidth
              variant="secondary"
              title="Xác nhận lịch còn đúng"
              busy={confirmAvailability.state === "sending"}
              disabled={stale || confirmAvailability.state === "unknown" || save.state === "unknown"}
              onPress={() => void handleConfirmAvailability()}
            />
            <Text style={styles.confirmCaption}>
              Quá 30 ngày không xác nhận hoặc lưu lại lịch, bạn tạm không được gợi ý cho phụ huynh. Lưu lịch cũng tính là xác nhận.
            </Text>
          </PaperCard>
        ) : null}
        {drafts > 0 ? (
          <Notice
            tone="warning"
            message={`Bạn có ${drafts} khung giờ chưa xác nhận. Phụ huynh chưa tìm thấy bạn trong các giờ này.`}
          />
        ) : null}
        {limit ? <Notice tone={limit.blocks ? "danger" : "warning"} message={limit.message} /> : null}
        {read.irregular && stored.some((window) => window.kind !== "BLOCKED" && vietnamDate(new Date(window.end)) >= today) ? (
          // The PH04 wording (#70 Q2) speaks of the child; Đính approved this one for the tutor (#69 Q3, #263 review).
          <Notice
            tone="warning"
            message={`Lịch rảnh của bạn có ngày khác mẫu tuần. Lưu ở đây sẽ thay toàn bộ lịch bằng mẫu tuần dưới đây.${
              keptBlocked ? " Ngày nghỉ và giờ bận đã có được giữ nguyên." : ""
            }`}
          />
        ) : null}
        <SectionHeader index="01" title="Chọn ngày mở lớp" meta={`${value.filter((day) => day.length > 0).length} ngày / tuần`} />
        {/* v2 (Figma 90:580, #278): the week on one paper card, as PH04. */}
        <PaperCard style={styles.week}>
          <WeekAvailability compact value={value} onChange={setValue} saved={read.available} />
        </PaperCard>
        <SectionHeader index="02" title="Phân bổ 4 tuần tiếp theo" />
        <PaperCard><View style={styles.weeks}>{[0, 1, 2, 3].map((week) => <View key={week} style={[styles.weekTile, week === 0 && styles.currentWeek]}><Text style={styles.weekTitle}>{`Tuần ${week + 1}`}</Text><Text style={styles.weekCount}>{`${value.reduce((count, day) => count + day.length, 0)} khung`}</Text><Text style={styles.caption}>Theo mẫu tuần</Text></View>)}</View></PaperCard>

      </ScrollView>
      {noFreeTime || hasChanges ? (
        <StickyActionBar>
          <Button singleLine
            variant={hasChanges ? "primary" : "secondary"}
            title="Xem lại"
            // Removing every slot of a stored calendar is a change to save (Đính, #263 review): the calendar is
            // replaced with no free time, so parents stop finding the tutor in the old hours.
            disabled={!hasChanges || limit?.blocks === true}
            onPress={() => {
              save.reset();
              onStep("review");
            }}
          />
          {hasChanges ? <Button singleLine variant="secondary" title="Bỏ thay đổi" onPress={discard} /> : null}
        </StickyActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  brand: { marginHorizontal: -spacing.md, marginTop: -spacing.md },
  weeks: { flexDirection: "row", gap: 6 },
  weekTile: { flex: 1, paddingVertical: 8, paddingHorizontal: 4, gap: 3, backgroundColor: colors.field, borderWidth: 1, borderColor: colors.rule, borderRadius: 11 },
  currentWeek: { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
  weekTitle: { ...typography.sectionLabel, color: colors.text },
  weekCount: { ...typography.sectionLabel, color: colors.successStrong },
  // The days carry their own rules and padding.
  week: { gap: 0, paddingTop: spacing.md, paddingBottom: spacing.sm },
  fill: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  heading: { ...typography.heading, color: colors.text },
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.body, color: colors.textMuted },
  caption: { ...typography.caption, color: colors.text },
  legend: { gap: spacing.sm },
  key: { gap: spacing.xs },
  confirmCard: { gap: spacing.sm },
  confirmDate: { ...typography.label },
  confirmDateOk: { color: colors.successStrong },
  confirmDateWarn: { color: colors.primary },
  confirmDateUnknown: { color: colors.textMuted },
  confirmCaption: { ...typography.caption, color: colors.textMuted },
});
