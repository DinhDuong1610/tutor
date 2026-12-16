// PH07 Chi tiết gia sư công khai (UC03, UC05; FR-05–FR-07, FR-12; BR07, CR-017). Thiết kế: docs/design/ui/screens/PH07.md
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { AvatarBadge, SectionHeading } from "@/features/home/components/v2Primitives";
import { useNeed, type NeedRevision } from "@/features/needs/api";
import { useStudents } from "@/features/students/api";
import { ApiError } from "@/shared/api/errors";
import {
  labelForOnlineTool,
  labelForTutorOccupation,
  type TeachingMode,
  type VerificationKind,
} from "@/shared/cr017Labels";
import { Button } from "@/shared/ui/Button";
import { Icon } from "@/shared/ui/Icon";
import { Notice } from "@/shared/ui/Notice";
import { paperCardStyle } from "@/shared/ui/PaperCard";
import { SpecRow, type SpecRowProps } from "@/shared/ui/SpecRow";
import { QueryScreen, type QueryState } from "@/shared/ui/QueryScreen";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { VerificationLabel } from "@/shared/ui/VerificationLabel";
import { WashiNoteCard } from "@/shared/ui/WashiNoteCard";
import { colors, fonts, radius, spacing, typography } from "@/shared/ui/theme";
import { useMatchingRun, useTutorPublic, type Candidate, type MatchingRun } from "../api";
import { ChildOfNeed } from "../components/ChildOfNeed";
import { ScheduleChips } from "../components/ScheduleChips";
import { detailScheduleText, distanceText, verifiedLabels } from "../text";

type Child = { id: string; displayName: string; grade: number };
type TutorPublic = Candidate["tutor"];
type Props = {
  tutorId: string;
  runId?: string;
  needId?: string;
  onBack: () => void;
  /** "Gửi đề nghị": PH08 for this candidate of this run (#72). */
  onSendOffer: () => void;
  /** Another child chosen in the switcher: the run is this child's need's, so the screen is left (as PH06). */
  onOtherChild: () => void;
  onManageStudents: () => void;
  /** The clock, so a test can pass the run's expiry. */
  now?: () => Date;
};

const VERIFIED_KIND_BADGE_LABELS: Record<VerificationKind, string> = {
  DEGREE: "✓ Bằng cấp",
  EXPERIENCE: "✓ Kinh nghiệm",
  CRIMINAL_RECORD: "✓ Lý lịch tư pháp",
};

/**
 * One candidate of a run as the parent compared it on PH06: the tutor's public profile at the version the run
 * found, the server's price for this need and the common sessions. Nothing private is read or shown: no photo,
 * contact, gender, base ward, or evidence (BR07, CR-017).
 */
export function TutorDetailScreen(props: Props) {
  const runId = props.runId?.trim() || undefined;
  const needId = props.needId?.trim() || undefined;
  return runId && needId
    ? <MatchingTutorDetail {...props} runId={runId} needId={needId} />
    : <PublicTutorDetail tutorId={props.tutorId} onBack={props.onBack} />;
}

/** Direct links have no matching terms: read only the approved public profile (BR07). */
function PublicTutorDetail({ tutorId, onBack }: Pick<Props, "tutorId" | "onBack">) {
  const current = useTutorPublic(tutorId);
  return (
    <QueryScreen title="Hồ sơ gia sư" onBack={onBack} query={current}>
      {(tutor) => (
        <ScrollView contentContainerStyle={styles.content}>
          <ProfileSummary tutor={tutor} />
          <View style={styles.section}>
            <Text style={styles.heading}>Học phí (tự khai)</Text>
            <Text style={styles.body}>{`${tutor.rateVnd60.toLocaleString("vi-VN")} ₫ / 60 phút`}</Text>
          </View>
          <WashiNoteCard
            title="Cách dạy (tự giới thiệu)"
            meta="Tự khai"
            quote={tutor.description}
            emptyMessage="Gia sư chưa giới thiệu phương pháp dạy."
          />
          <ExtraInfoSection tutor={tutor} />
        </ScrollView>
      )}
    </QueryScreen>
  );
}

function MatchingTutorDetail({
  tutorId,
  runId,
  needId,
  onBack,
  onSendOffer,
  onOtherChild,
  onManageStudents,
  now = () => new Date(),
}: Props & { runId: string; needId: string }) {
  const run = useMatchingRun(runId);
  const current = useTutorPublic(tutorId, runId);
  const need = useNeed(needId);
  const students = useStudents();
  // A 404 on the current profile is a state of this screen (hidden or gone), not a failed read.
  const hidden = current.error instanceof ApiError && current.error.kind === "not-found";
  const errors = [run.error, hidden ? null : current.error, need.error, students.error].filter((error) => error !== null);
  const query: QueryState<{ run: MatchingRun; current: TutorPublic | null; need: NeedRevision; students: Child[] }> = {
    isPending: errors.length === 0 && (run.isPending || (current.isPending && !hidden) || need.isPending || students.isPending),
    isError: errors.length > 0,
    error: errors[0] ?? null,
    data:
      run.data && (current.data || hidden) && need.data && students.data
        ? {
            run: run.data,
            // TanStack Query keeps the last 200 in `data` after a reread fails, so a profile hidden since must
            // not pass as current (Codex, #275).
            current: hidden ? null : (current.data ?? null),
            need: need.data,
            students: students.data.pages.flatMap((page) => page.items),
          }
        : undefined,
    refetch: () => Promise.all([run.refetch(), current.refetch(), need.refetch(), students.refetch()]),
  };
  return (
    <QueryScreen title="Hồ sơ gia sư" onBack={onBack} query={query}>
      {(loaded) => {
        const candidate = loaded.run.candidates.find((c) => c.tutor.tutorId === tutorId);
        const child = loaded.students.find((s) => s.id === loaded.need.data.studentId);
        // Not a candidate of this run, hidden since, or a newer profile version than the one compared. A run of
        // an older version of the need is out too: its price is for that version's duration, which getNeed no
        // longer returns, and PH06 shows such a run for reference only (Codex, #274).
        const available =
          candidate !== undefined &&
          loaded.run.needVersionId === loaded.need.data.versionId &&
          loaded.current !== null &&
          loaded.current.profileVersionId === candidate.tutor.profileVersionId;
        const needMode = loaded.need.data.draft.teachingMode ?? "ONLINE";
        return (
          <View style={styles.fill}>
            <ChildOfNeed
              students={loaded.students}
              childId={loaded.need.data.studentId}
              onOtherChild={onOtherChild}
              onManageStudents={onManageStudents}
            />
            {available ? (
              <>
                <Detail
                  candidate={candidate}
                  expired={new Date(loaded.run.expiresAt).getTime() <= now().getTime()}
                  childName={child?.displayName ?? null}
                  needMode={needMode}
                  budgetVndSession={loaded.need.data.draft.budgetVndSession ?? 0}
                />
                <StickyActionBar
                  price={{
                    value: `${candidate.priceVndSession.toLocaleString("vi-VN")} ₫`,
                    unit: `/ buổi ${loaded.need.data.draft.durationMinutes ?? 0}p`,
                  }}
                >
                  <Button title={`Gửi đề nghị cho ${candidate.tutor.displayName}`} onPress={onSendOffer} />
                </StickyActionBar>
              </>
            ) : (
              <>
                <ScrollView contentContainerStyle={styles.content}>
                  <Notice tone="danger" message="Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem." />
                  <Text style={styles.bodyMuted}>Hồ sơ có thể đã ẩn hoặc thay đổi. Quay lại danh sách và tìm lại để có kết quả mới.</Text>
                </ScrollView>
                <StickyActionBar>
                  <Button title="Quay lại danh sách" onPress={onBack} />
                </StickyActionBar>
              </>
            )}
          </View>
        );
      }}
    </QueryScreen>
  );
}

function Detail({
  candidate,
  expired,
  childName,
  needMode,
  budgetVndSession,
}: {
  candidate: Candidate;
  expired: boolean;
  childName: string | null;
  needMode: TeachingMode;
  budgetVndSession: number;
}) {
  const { tutor } = candidate;
  const showDistance = (needMode === "IN_PERSON" || needMode === "BOTH") && candidate.distanceKm != null;
  const budgetText = budgetVndSession <= 0 ? "Chưa có trần"
    : candidate.priceVndSession === budgetVndSession ? "Bằng trần"
      : candidate.priceVndSession > budgetVndSession ? "Vượt trần"
        : `Dưới trần ${Math.round((1 - candidate.priceVndSession / budgetVndSession) * 100)}%`;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      {/* The run is past expiresAt: kept for reference, as PH06 shows it (Huy, #275). */}
      {expired ? (
        <Notice tone="warning" message="Kết quả này đã cũ. Tìm lại để có danh sách theo giá và lịch hiện tại." />
      ) : null}
      <ProfileSummary tutor={tutor} needMode={needMode} distanceKm={showDistance ? candidate.distanceKm : null} specs={[
        { label: "Kinh nghiệm", value: `${tutor.experienceMonths} tháng (tự khai)` },
        { label: "Lịch khớp con", value: `Đủ ${candidate.commonSchedule.length} buổi`, tone: "success" },
        { label: "So với trần", value: budgetText, tone: "accent" },
      ]} />
      <SectionHeading number="01" label={childName ? `LỊCH RẢNH KHỚP ${childName.toLocaleUpperCase("vi-VN")}` : "LỊCH RẢNH KHỚP CON"} right={{ kind: "note", text: "Giờ VN" }} />
      <View style={styles.section}>
        <ScheduleChips windows={candidate.commonSchedule} />
        <Text style={styles.heading}>Giờ chung trong chu kỳ</Text>
        <Text style={styles.body}>{detailScheduleText(candidate.commonSchedule)}</Text>
      </View>
      <SectionHeading number="02" label="PHƯƠNG PHÁP GIẢNG DẠY" />
      <WashiNoteCard
        title="Cách dạy (tự giới thiệu)"
        meta="Tự khai"
        quote={tutor.description}
        emptyMessage="Gia sư chưa giới thiệu phương pháp dạy."
      />
      <ExtraInfoSection
        tutor={tutor}
        distanceKm={showDistance ? candidate.distanceKm : null}
        responseTimeHours={candidate.responseTimeHours}
      />
    </ScrollView>
  );
}

function ExtraInfoSection({
  tutor,
  distanceKm = null,
  responseTimeHours = null,
}: {
  tutor: TutorPublic;
  distanceKm?: number | null;
  responseTimeHours?: number | null;
}) {
  const verifiedKinds = tutor.verifiedKinds ?? [];
  const onlineTools = tutor.onlineTools ?? [];
  const hasAny =
    verifiedKinds.length > 0 ||
    tutor.occupation != null ||
    onlineTools.length > 0 ||
    distanceKm != null ||
    responseTimeHours != null;
  const captionParts = [
    distanceKm != null ? "Khoảng cách ước lượng theo tâm xã/phường, không phải địa chỉ thật." : null,
    "Thời gian trả lời chỉ hiện khi gia sư đã trả lời từ 5 đề nghị.",
  ].filter(Boolean);

  return (
    <>
      {hasAny ? (
        <>
          <SectionHeading
            number="03"
            label="THÔNG TIN THÊM"
            right={{ kind: "note", text: "Tự khai trừ khi ghi đã xác minh" }}
          />
          <View style={styles.section}>
            {verifiedKinds.length > 0 ? (
              <View style={styles.verifiedGroup}>
                <Text style={styles.verifiedHeading}>Đã xác minh bởi quản trị</Text>
                <View style={styles.badgeWrap}>
                  {verifiedKinds.map((kind) => (
                    <View key={kind} style={styles.verifiedKindBadge}>
                      <Text style={styles.verifiedKindText}>{VERIFIED_KIND_BADGE_LABELS[kind]}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {tutor.occupation ? (
              <InfoRow
                label="Nghề nghiệp"
                value={labelForTutorOccupation(tutor.occupation)}
                selfDeclared
              />
            ) : null}

            {onlineTools.length > 0 ? (
              <InfoRow
                label="Công cụ dạy trực tuyến"
                value={onlineTools.map(labelForOnlineTool).join(", ")}
                selfDeclared
              />
            ) : null}

            {distanceKm != null ? (
              <InfoRow
                label="Khoảng cách"
                value={distanceText(distanceKm)}
              />
            ) : null}

            {responseTimeHours !== null && responseTimeHours !== undefined ? (
              <InfoRow
                label="Phản hồi đề nghị"
                value={`thường trả lời trong ${responseTimeHours} giờ`}
              />
            ) : null}

            <Text style={styles.caption}>{captionParts.join(" ")}</Text>
          </View>
        </>
      ) : null}

      <View style={styles.privacyRow}>
        <Icon name="info" size={14} color={colors.textMuted} />
        <Text style={styles.privacyText}>
          Hồ sơ đã kiểm tra chứng chỉ theo phạm vi Toán 8, đại số. Minh chứng gốc, nơi ở của gia sư và liên hệ riêng không công khai.
        </Text>
      </View>
    </>
  );
}

function InfoRow({
  label,
  value,
  selfDeclared = false,
}: {
  label: string;
  value: string;
  selfDeclared?: boolean;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <View style={styles.infoRight}>
        <Text style={styles.infoValue}>{value}</Text>
        {selfDeclared ? (
          <View style={styles.selfTag}>
            <Text style={styles.selfTagText}>tự khai</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function ProfileSummary({ tutor, distanceKm = null, needMode, specs }: { tutor: TutorPublic; distanceKm?: number | null; needMode?: TeachingMode; specs?: SpecRowProps["items"] }) {
  const verified = verifiedLabels(tutor.verificationScopes);
  const mode = needMode ?? tutor.teachingMode;
  const modeText = mode ? { ONLINE: "Học trực tuyến", IN_PERSON: "Học trực tiếp", BOTH: "Học trực tuyến hoặc trực tiếp" }[mode] : null;
  const subParts = [
    modeText,
    distanceKm != null ? distanceText(distanceKm) : null,
  ].filter(Boolean);

  return (
    <>
      <View style={styles.profile}>
        <View style={styles.profileHeader}>
          <AvatarBadge name={tutor.displayName} size={62} tone="info" />
          <View style={styles.profileText}>
            <Text accessibilityRole="header" style={styles.name}>{tutor.displayName}</Text>
            <View style={styles.labels}>
              {verified.labels.map((label, index) => (
                <VerificationLabel key={`${label}-${index}`} kind="verified" text={label} />
              ))}
              {verified.more ? <VerificationLabel kind="verified" text={verified.more} /> : null}
              {!specs ? <VerificationLabel kind="self" text={`Kinh nghiệm ${tutor.experienceMonths} tháng (tự khai)`} /> : null}
            </View>
            {subParts.length > 0 ? <Text style={styles.subLine}>{subParts.join(" · ")}</Text> : null}
          </View>
        </View>
        {specs ? <SpecRow items={specs} /> : null}
      </View>
      <Text style={styles.caption}>Nhãn xác minh chỉ nói phạm vi đã kiểm minh chứng, không bảo đảm chất lượng giảng dạy.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  profileHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  profileText: { flex: 1, gap: spacing.xs },
  profile: { backgroundColor: colors.brandBar, borderRadius: 26, padding: spacing.md, gap: spacing.sm },
  content: { gap: spacing.lg, padding: spacing.md },
  name: { ...typography.title, color: colors.text },
  subLine: { ...typography.caption, color: colors.textMuted },
  labels: { gap: spacing.xs },
  // v2 (Figma 88:589, #278): each part of the profile on a paper card.
  section: { gap: spacing.sm, padding: spacing.md, ...paperCardStyle },
  heading: { ...typography.heading, color: colors.text },
  body: { ...typography.body, color: colors.text },
  bodyMuted: { ...typography.body, color: colors.textMuted },
  caption: { ...typography.caption, color: colors.textMuted },
  verifiedGroup: { gap: spacing.xs, paddingBottom: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  verifiedHeading: { ...typography.label, color: colors.text },
  badgeWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  verifiedKindBadge: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.successBorder,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  verifiedKindText: { fontFamily: fonts.bold, fontSize: 11.5, lineHeight: 16, color: colors.successStrong },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  infoLabel: { ...typography.caption, color: colors.textMuted, flexShrink: 1 },
  infoRight: { flexDirection: "row", alignItems: "center", gap: spacing.xs, flex: 1, justifyContent: "flex-end", flexWrap: "wrap" },
  infoValue: { ...typography.bodyStrong, color: colors.text, textAlign: "right", flexShrink: 1 },
  selfTag: { backgroundColor: "#F2ECE1", borderRadius: radius.full, paddingHorizontal: 7, paddingVertical: 2 },
  selfTagText: { fontFamily: fonts.semiBold, fontSize: 10, lineHeight: 14, color: colors.textMuted },
  privacyRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs, paddingHorizontal: 4 },
  privacyText: { ...typography.caption, color: colors.textMuted, flex: 1 },
});
