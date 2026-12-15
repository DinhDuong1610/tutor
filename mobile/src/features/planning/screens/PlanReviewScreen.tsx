// GS10 Duyệt và công bố bài soạn (UC11; FR-27–29; TX13–TX14; AC-UC11-01, AC-UC11-03; BR08).
// Thiết kế: docs/design/ui/screens/GS10.md
import { formatTime } from "@tutorbridge/shared";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { combine } from "@/features/classes/api";
import { dayMonth, vietnamDay, weekdayName, type Session } from "@/features/classes/weeks";
import type { MaterialVersion } from "@/features/materials/labels";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Icon } from "@/shared/ui/Icon";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { isLostAccess } from "@/shared/ui/QueryScreen";
import { PlanningQueryScreen as QueryScreen } from "../components/PlanningQueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import { AiDraftNotice } from "../components/AiDraftNotice";
import {
  useApprovePlanVersion,
  useCreatePlanVersion,
  useOptionalPublication,
  usePlanDraft,
  usePlanningClass,
  usePlanningMaterials,
  usePlanningSessions,
  usePublishPlanVersion,
  type OptionalPublication,
} from "../api";
import {
  DRAFT_STATE_LABELS,
  PUBLISHED_STATE_LABEL,
  sumActivityMinutes,
  type PlanDraft,
  type Publication,
} from "../labels";
import { buildDraftInput } from "../schemas";

type Props = {
  planVersionId: string;
  onBack: () => void;
  /** Returns to GS09 draft overview/editor to fix duration or warnings. */
  onEditDraft: (planVersionId: string) => void;
  /** Opens GS09 activity editor for the activity citing a revoked source. */
  onEditActivity: (planVersionId: string, ordinal: number) => void;
  /** Opens GS09 when branching a published version into a new draft. */
  onOpenDraft: (newPlanVersionId: string) => void;
  /** Optional navigation to CL06 published view as seen by parents. */
  onOpenPublication?: (classId: string, sessionId: string) => void;
};

type CitedSource = {
  materialVersionId: string;
  materialTitle: string;
  activityOrdinals: number[];
};

const STALE_MESSAGE =
  "Bài soạn đã thay đổi từ lúc bạn mở. Tải lại để kiểm tra bản mới nhất trước khi duyệt hoặc công bố.";

function collectCitedSources(draft: PlanDraft): CitedSource[] {
  const map = new Map<string, CitedSource>();
  for (const citation of draft.citations) {
    const existing = map.get(citation.materialVersionId);
    if (existing) {
      if (
        citation.activityOrdinal !== undefined &&
        !existing.activityOrdinals.includes(citation.activityOrdinal)
      ) {
        existing.activityOrdinals.push(citation.activityOrdinal);
      }
    } else {
      map.set(citation.materialVersionId, {
        materialVersionId: citation.materialVersionId,
        materialTitle: citation.materialTitle,
        activityOrdinals:
          citation.activityOrdinal !== undefined ? [citation.activityOrdinal] : [],
      });
    }
  }
  return [...map.values()];
}

function isSourceServerRejection(code: string | undefined): boolean {
  return code === "SOURCE_REVOKED" || code === "SOURCE_SEGMENT_NOT_USABLE";
}

export function PlanReviewScreen({
  planVersionId,
  onBack,
  onEditDraft,
  onEditActivity,
  onOpenDraft,
  onOpenPublication,
}: Props) {
  const draftQuery = usePlanDraft(planVersionId);
  const draft = isLostAccess(draftQuery.error) ? undefined : draftQuery.data?.data;
  const clsQuery = usePlanningClass(draft?.classId);
  const sessionsQuery = usePlanningSessions(draft?.classId);
  const materialsQuery = usePlanningMaterials(draft?.classId);
  // Hoist mutations above QueryScreen so transient refetches never wipe CommandStatus or retry keys.
  const approve = useApprovePlanVersion(planVersionId);
  const publish = usePublishPlanVersion(draft?.classId ?? "", draft?.sessionId ?? "");
  const branchDraft = useCreatePlanVersion(draft?.classId ?? "", draft?.sessionId ?? "");
  const [sourceRejectedByServer, setSourceRejectedByServer] = useState(false);

  const needsPub =
    draft?.state === "APPROVED" &&
    approve.state !== "confirmed" &&
    publish.state !== "sending" &&
    publish.state !== "confirmed";

  const pubQuery = useOptionalPublication(draft?.classId, draft?.sessionId, needsPub);

  const parts = [
    draftQuery,
    ...(draft ? [clsQuery, sessionsQuery, materialsQuery] : []),
    ...(needsPub ? [pubQuery] : []),
  ];

  const ready =
    draftQuery.data !== undefined &&
    clsQuery.data !== undefined &&
    sessionsQuery.data !== undefined &&
    materialsQuery.data !== undefined &&
    (!needsPub || pubQuery.data !== undefined);

  const combinedData = ready
    ? {
        revision: draftQuery.data!,
        cls: clsQuery.data!,
        sessions: sessionsQuery.data!,
        materials: materialsQuery.data!,
        pubResult:
          publish.state === "confirmed" && publish.result
            ? ({ kind: "published", publication: publish.result.data } as OptionalPublication)
            : needsPub
              ? pubQuery.data!
              : ({ kind: "unpublished" } as OptionalPublication),
      }
    : undefined;

  const session =
    draft && sessionsQuery.data
      ? sessionsQuery.data.find((s) => s.id === draft.sessionId)
      : undefined;

  const publishedMatch =
    publish.state === "confirmed" && publish.result
      ? publish.result.data
      : draft?.state === "APPROVED" &&
          pubQuery.data?.kind === "published" &&
          pubQuery.data.publication.planVersionId === draft.id
        ? pubQuery.data.publication
        : null;

  const headerTitle = publishedMatch
    ? draft!.title
    : draft
      ? `Duyệt bài: ${draft.title}`
      : "Duyệt và công bố bài soạn";

  const subtitle = draft
    ? session
      ? `Buổi ${session.ordinal} · ${weekdayName(vietnamDay(session.during.start))}, ${dayMonth(vietnamDay(session.during.start))} · Bản ${draft.version}`
      : `Bản ${draft.version}`
    : undefined;

  const badge = publishedMatch
    ? PUBLISHED_STATE_LABEL
    : draft
      ? DRAFT_STATE_LABELS[draft.state]
      : undefined;

  return (
    <QueryScreen
      title={headerTitle}
      subtitle={subtitle}
      headerRight={badge ? <StatusLabel {...badge} /> : undefined}
      onBack={onBack}
      query={combine(parts, combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => {
        const currentDraft = loaded.revision.data;
        const currentSession = loaded.sessions.find((s) => s.id === currentDraft.sessionId);
        const currentPublication =
          publish.state === "confirmed" && publish.result
            ? publish.result.data
            : currentDraft.state === "APPROVED" &&
                loaded.pubResult.kind === "published" &&
                loaded.pubResult.publication.planVersionId === currentDraft.id
              ? loaded.pubResult.publication
              : null;

        return (
          <PlanReviewBody
            draft={currentDraft}
            draftEtag={loaded.revision.etag}
            targetMinutes={loaded.cls.durationMinutes}
            classEnded={loaded.cls.state === "ENDED"}
            session={currentSession}
            materials={loaded.materials}
            publication={currentPublication}
            pubResult={loaded.pubResult}
            staleNotice={staleNotice}
            approve={approve}
            publish={publish}
            branchDraft={branchDraft}
            sourceRejectedByServer={sourceRejectedByServer}
            onSourceRejected={() => {
              setSourceRejectedByServer(true);
              void materialsQuery.refetch();
              void draftQuery.refetch();
            }}
            onReload={async () => {
              const results = await Promise.all([
                draftQuery.refetch(),
                clsQuery.refetch(),
                sessionsQuery.refetch(),
                materialsQuery.refetch(),
                ...(currentDraft.state === "APPROVED" ? [pubQuery.refetch()] : []),
              ]);
              const ok = results.every((r) => !r.isError);
              if (ok) {
                approve.reset();
                publish.reset();
                branchDraft.reset();
                setSourceRejectedByServer(false);
              }
              return ok;
            }}
            onBack={onBack}
            onEditDraft={onEditDraft}
            onEditActivity={onEditActivity}
            onOpenDraft={onOpenDraft}
            onOpenPublication={onOpenPublication}
          />
        );
      }}
    </QueryScreen>
  );
}

function PlanReviewBody({
  draft,
  draftEtag,
  targetMinutes,
  classEnded,
  session,
  materials,
  publication,
  pubResult,
  staleNotice,
  approve,
  publish,
  branchDraft,
  sourceRejectedByServer,
  onSourceRejected,
  onReload,
  onBack,
  onEditDraft,
  onEditActivity,
  onOpenDraft,
  onOpenPublication,
}: {
  draft: PlanDraft;
  draftEtag: string;
  targetMinutes: number;
  classEnded: boolean;
  session: Session | undefined;
  materials: readonly MaterialVersion[];
  publication: Publication | null;
  pubResult: OptionalPublication;
  staleNotice: React.ReactNode;
  approve: ReturnType<typeof useApprovePlanVersion>;
  publish: ReturnType<typeof usePublishPlanVersion>;
  branchDraft: ReturnType<typeof useCreatePlanVersion>;
  sourceRejectedByServer: boolean;
  onSourceRejected: () => void;
  onReload: () => Promise<boolean>;
  onBack: () => void;
  onEditDraft: (planVersionId: string) => void;
  onEditActivity: (planVersionId: string, ordinal: number) => void;
  onOpenDraft: (newPlanVersionId: string) => void;
  onOpenPublication?: (classId: string, sessionId: string) => void;
}) {
  const totalMinutes = sumActivityMinutes(draft.activities);
  const durationOk = totalMinutes === targetMinutes;
  const citedSources = collectCitedSources(draft);
  const materialById = new Map(materials.map((m) => [m.id, m]));
  const revokedSources = citedSources.filter((src) => {
    const mat = materialById.get(src.materialVersionId);
    return mat === undefined || mat.state !== "READY" || !mat.capabilities.readDerivative;
  });

  const serverSourceError =
    sourceRejectedByServer ||
    (approve.state === "failed" && isSourceServerRejection(approve.error?.code)) ||
    (publish.state === "failed" && isSourceServerRejection(publish.error?.code));

  const sourceOk = revokedSources.length === 0 && !serverSourceError;
  const warningsOk = draft.warnings.length === 0;
  const passedCount = (durationOk ? 1 : 0) + (sourceOk ? 1 : 0) + (warningsOk ? 1 : 0) + 1;
  const allChecksPass = durationOk && sourceOk && warningsOk;

  const firstRevoked = revokedSources[0] ?? (serverSourceError ? citedSources[0] : undefined);
  const firstRevokedOrdinal = firstRevoked?.activityOrdinals[0];

  const activeCmd =
    publish.state !== "idle"
      ? publish
      : approve.state !== "idle"
        ? approve
        : branchDraft;

  const stale =
    (approve.state === "failed" && approve.error?.kind === "stale") ||
    (publish.state === "failed" && publish.error?.kind === "stale");
  const busy =
    approve.state === "sending" ||
    publish.state === "sending" ||
    branchDraft.state === "sending";
  const hasUnknown =
    approve.state === "unknown" ||
    publish.state === "unknown" ||
    branchDraft.state === "unknown";
  const blocked = classEnded || busy || hasUnknown || stale;

  const runPublish = async (planRevision: number, targetVersionId: string) => {
    const pubRes = await publish.submit({ planRevision, planVersionId: targetVersionId });
    if (!pubRes && isSourceServerRejection(publish.error?.code)) {
      onSourceRejected();
    }
    return pubRes;
  };

  const handleApproveAndPublish = async () => {
    if (!allChecksPass || blocked) return;
    approve.reset();
    publish.reset();
    const approved = await approve.submit({ etag: draftEtag });
    if (!approved) {
      if (isSourceServerRejection(approve.error?.code)) {
        onSourceRejected();
      }
      return;
    }
    await runPublish(approved.data.planRevision, approved.data.id);
  };

  const handlePublishOnly = async () => {
    if (!sourceOk || blocked) return;
    publish.reset();
    await runPublish(draft.planRevision, draft.id);
  };

  const handleBranchNewDraft = async () => {
    if (classEnded || busy || hasUnknown) return;
    const created = await branchDraft.submit(
      buildDraftInput(draft, { baseVersionId: draft.id }),
    );
    if (created) {
      onOpenDraft(created.data.id);
    }
  };

  const handleRetryActive = async () => {
    if (publish.state === "unknown") {
      const pubRes = await publish.retry();
      if (!pubRes && isSourceServerRejection(publish.error?.code)) {
        onSourceRejected();
      }
      return pubRes;
    }
    if (approve.state === "unknown") {
      const approved = await approve.retry();
      if (!approved) {
        if (isSourceServerRejection(approve.error?.code)) {
          onSourceRejected();
        }
        return approved;
      }
      return runPublish(approved.data.planRevision, approved.data.id);
    }
    if (branchDraft.state === "unknown") {
      const created = await branchDraft.retry();
      if (created) onOpenDraft(created.data.id);
      return created;
    }
    return undefined;
  };

  const openFixSource = () => {
    if (firstRevokedOrdinal !== undefined) {
      onEditActivity(draft.id, firstRevokedOrdinal);
    } else {
      onEditDraft(draft.id);
    }
  };

  if (publication) {
    const pubDay = vietnamDay(publication.publishedAt);
    const sessionLabel = session ? `buổi ${session.ordinal}` : "buổi học này";
    const sourceMeta =
      citedSources.length > 0 ? `${citedSources.length} nguồn` : "Gia sư tự biên soạn";

    return (
      <View style={styles.fill}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {staleNotice}
          {classEnded ? (
            <Notice
              tone="info"
              message="Lớp học đã kết thúc. Bản đã công bố vẫn hiển thị trong thời hạn lưu trữ, không thể tạo bản sửa mới."
            />
          ) : null}

          <Notice
            tone="success"
            title={`Đã công bố cho ${sessionLabel}.`}
            message="Phụ huynh của lớp xem được từ bây giờ. Sửa bài sẽ tạo nháp mới; phụ huynh vẫn thấy bản này tới khi bạn công bố bản mới."
          />

          <PaperCard style={styles.cardList}>
            <View style={styles.checkRow}>
              <View style={styles.passBadge}>
                <Icon name="check_circle" color={colors.success} size={18} />
              </View>
              <View style={styles.checkBody}>
                <Text style={styles.rowTitle}>
                  {`Công bố lúc ${formatTime(publication.publishedAt)}, ${dayMonth(pubDay)}`}
                </Text>
                <Text style={styles.rowSub}>
                  {`Bởi bạn · Bản ${draft.version} · ${sourceMeta}`}
                </Text>
              </View>
            </View>
          </PaperCard>

          {onOpenPublication ? (
            <LinkButton
              title="Xem bài soạn đã công bố ›"
              align="start"
              onPress={() => onOpenPublication(draft.classId, draft.sessionId)}
            />
          ) : null}

          {branchDraft.state !== "confirmed" ? (
            <CommandStatus
              command={{ ...branchDraft, retry: handleRetryActive }}
              confirmedMessage=""
            />
          ) : null}
        </ScrollView>

        {!classEnded ? (
          <StickyActionBar>
            <Button singleLine
              title="Sửa thành nháp mới ›"
              busy={branchDraft.state === "sending"}
              disabled={busy || hasUnknown}
              onPress={() => void handleBranchNewDraft()}
            />
          </StickyActionBar>
        ) : null}
      </View>
    );
  }

  const isApprovedUnpublished = draft.state === "APPROVED";
  const otherPublishedLive =
    isApprovedUnpublished &&
    pubResult.kind === "published" &&
    pubResult.publication.planVersionId !== draft.id;

  const durationDetail = durationOk
    ? "Khớp thời lượng buổi"
    : totalMinutes < targetMinutes
      ? `Thiếu ${targetMinutes - totalMinutes} phút so với buổi học`
      : `Thừa ${totalMinutes - targetMinutes} phút so với buổi học`;

  const sourceTitle = sourceOk
    ? citedSources.length > 0
      ? `${citedSources.length} nguồn còn quyền`
      : "Không dùng nguồn ngoài"
    : revokedSources.length > 0
      ? `${revokedSources.length} nguồn đã bị thu hồi`
      : "Nguồn không còn dùng được";

  const sourceDetail = sourceOk
    ? citedSources.length > 0
      ? citedSources.map((s) => s.materialTitle).join(" · ")
      : "Gia sư tự biên soạn"
    : revokedSources.length > 0
      ? revokedSources.map((s) => s.materialTitle).join(" · ")
      : firstRevoked?.materialTitle ?? "Cần kiểm tra lại nguồn trích dẫn";

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {staleNotice}

        {classEnded ? (
          <Notice
            tone="info"
            message="Lớp học đã kết thúc nên không thể duyệt hoặc công bố bài soạn mới."
          />
        ) : null}

        {!sourceOk ? (
          <Notice
            tone="danger"
            title="Một nguồn đã bị thu hồi."
            message={
              firstRevoked
                ? `“${firstRevoked.materialTitle}” không còn dùng được. Bỏ nguồn này khỏi ${
                    firstRevokedOrdinal ? `hoạt động ${firstRevokedOrdinal}` : "bài soạn"
                  } hoặc thay nguồn khác rồi duyệt lại.`
                : "Một nguồn học liệu không còn dùng được. Bỏ nguồn này hoặc thay nguồn khác rồi duyệt lại."
            }
            action={
              classEnded ? undefined : (
                <Button singleLine
                  title={firstRevokedOrdinal ? `Sửa hoạt động ${firstRevokedOrdinal} ›` : "Sửa bài soạn ›"}
                  onPress={openFixSource}
                />
              )
            }
          />
        ) : isApprovedUnpublished ? (
          <Notice
            tone="info"
            title="Đã duyệt, chưa công bố."
            message={
              otherPublishedLive
                ? "Bản này đã duyệt nhưng phụ huynh vẫn đang xem bản cũ hơn. Bấm “Công bố ›” để cập nhật cho lớp."
                : "Bản này đã duyệt nhưng phụ huynh chưa thấy. Bấm “Công bố ›” để gửi cho lớp."
            }
          />
        ) : !allChecksPass ? (
          <Notice
            tone="warning"
            title="Chưa duyệt được."
            message="Xử lý hết cảnh báo dưới đây rồi quay lại duyệt."
          />
        ) : null}

        <SectionHeader title="Kiểm tra trước khi công bố" meta={`Đạt ${passedCount}/4`} />
        <AiDraftNotice origin={draft.origin} />
        <PaperCard style={styles.cardList}>
          <CheckRow
            status={durationOk ? "pass" : "warn"}
            title={`Tổng thời gian ${totalMinutes}/${targetMinutes} phút`}
            detail={durationDetail}
            editLabel={!durationOk && !classEnded ? "Sửa tổng thời gian" : undefined}
            onEdit={!durationOk && !classEnded ? () => onEditDraft(draft.id) : undefined}
          />
          <View style={styles.rowDivider} />
          <CheckRow
            status={sourceOk ? "pass" : "danger"}
            title={sourceTitle}
            detail={sourceDetail}
            editLabel={!sourceOk && !classEnded ? "Sửa nguồn trích dẫn" : undefined}
            onEdit={!sourceOk && !classEnded ? openFixSource : undefined}
          />
          <View style={styles.rowDivider} />
          <CheckRow
            status={warningsOk ? "pass" : "warn"}
            title={
              warningsOk
                ? sourceOk
                  ? "Không còn cảnh báo"
                  : "Không còn cảnh báo khác"
                : `${draft.warnings.length} cảnh báo chưa xử lý`
            }
            detail={warningsOk ? "Đã xử lý hết" : draft.warnings.join(" · ")}
            editLabel={!warningsOk && !classEnded ? "Sửa cảnh báo" : undefined}
            onEdit={!warningsOk && !classEnded ? () => onEditDraft(draft.id) : undefined}
          />
          <View style={styles.rowDivider} />
          <CheckRow
            status="pass"
            title="Đáp án dự kiến để riêng"
            detail="Phụ huynh không thấy phần này"
          />
        </PaperCard>

        {!isApprovedUnpublished && allChecksPass ? (
          <Notice
            tone="info"
            title="Phụ huynh thấy gì"
            message={
              citedSources.length === 0 || draft.origin === "MANUAL"
                ? "Mục tiêu, hoạt động, bài tập về nhà và tên nguồn. Bài ghi nhãn “Gia sư tự biên soạn”."
                : "Mục tiêu, hoạt động, bài tập về nhà và tên nguồn. Đáp án dự kiến giữ riêng cho gia sư."
            }
          />
        ) : null}

        {stale ? (
          <Notice
            tone="warning"
            title="Bài soạn vừa thay đổi"
            message={STALE_MESSAGE}
            action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void onReload()} />}
          />
        ) : !sourceRejectedByServer && activeCmd.state !== "confirmed" ? (
          <CommandStatus
            command={{ ...activeCmd, retry: handleRetryActive }}
            confirmedMessage=""
          />
        ) : null}
      </ScrollView>

      {!classEnded ? (
        <StickyActionBar>
          <View style={styles.footerRow}>
            <View style={styles.backWrap}>
              <Button singleLine
                variant="secondary"
                title="Quay lại sửa"
                disabled={busy}
                onPress={onBack}
              />
            </View>
            {isApprovedUnpublished && sourceOk ? (
              <View style={styles.primaryWrap}>
                <Button singleLine
                  title="Công bố ›"
                  busy={publish.state === "sending"}
                  disabled={blocked}
                  onPress={() => void handlePublishOnly()}
                />
              </View>
            ) : !isApprovedUnpublished && allChecksPass ? (
              <View style={styles.primaryWrap}>
                <Button singleLine
                  title="Duyệt và công bố ›"
                  size="sm"
                  busy={approve.state === "sending" || publish.state === "sending"}
                  disabled={blocked}
                  onPress={() => void handleApproveAndPublish()}
                />
              </View>
            ) : null}
          </View>
        </StickyActionBar>
      ) : null}
    </View>
  );
}

function CheckRow({
  status,
  title,
  detail,
  editLabel,
  onEdit,
}: {
  status: "pass" | "warn" | "danger";
  title: string;
  detail: string;
  editLabel?: string;
  onEdit?: () => void;
}) {
  const badgeStyle =
    status === "pass"
      ? styles.passBadge
      : status === "warn"
        ? styles.warnBadge
        : styles.dangerBadge;
  const iconName = status === "pass" ? "check" : status === "warn" ? "warning" : "error";
  const iconColor =
    status === "pass" ? colors.onPrimary : status === "warn" ? colors.warning : colors.danger;
  const titleStyle = status === "danger" ? styles.rowTitleDanger : styles.rowTitle;

  return (
    <View style={styles.checkRow}>
      <View style={badgeStyle}>
        <Icon name={iconName} color={iconColor} size={18} />
      </View>
      <View style={styles.checkBody}>
        <Text style={titleStyle}>{title}</Text>
        <Text style={styles.rowSub}>{detail}</Text>
      </View>
      {onEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editLabel ?? "Sửa"}
          onPress={onEdit}
          style={({ pressed }) => [styles.editLink, pressed && styles.editLinkPressed]}
        >
          <Text style={styles.editLinkText}>Sửa ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  scrollContent: { gap: spacing.section, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  cardList: { gap: 0, paddingVertical: spacing.xs },
  checkRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  passBadge: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.successStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  warnBadge: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.warningSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerBadge: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.dangerSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBody: { flex: 1, gap: 2 },
  rowTitle: { ...typography.rowTitle, color: colors.text },
  rowTitleDanger: { ...typography.rowTitle, color: colors.danger },
  rowSub: { ...typography.meta, color: colors.textMuted },
  editLink: { minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center", alignItems: "flex-end" },
  editLinkPressed: { backgroundColor: colors.accentSurface, borderRadius: radius.sm },
  editLinkText: { ...typography.label, color: colors.primary },
  footerRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  backWrap: { flexGrow: 1, flexBasis: 120 },
  primaryWrap: { flexGrow: 2, flexBasis: 184 },
});
