// GS07 Nguồn và quyền học liệu (UC10; FR-22, FR-23, FR-42; AC-UC10-01–04; BR08). Thiết kế: docs/design/ui/screens/GS07.md
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { combine } from "@/features/classes/api";
import { ApiError } from "@/shared/api/errors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { Icon } from "@/shared/ui/Icon";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard, paperCardStyle } from "@/shared/ui/PaperCard";
import { isLostAccess, QueryBody, QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import {
  useMarkMaterialReady,
  useMaterialGrants,
  useMaterialVersion,
  useOpenOriginal,
  useRevokeMaterial,
  useSetSourceSegmentUsability,
  useSourceSegment,
  useSourceSegments,
} from "../api";
import {
  failureReason,
  formatPageList,
  groupMaterialGrants,
  MATERIAL_STATE_LABELS,
  materialSubtitle,
  mediaLabel,
  REVOCATION_REASON_OPTIONS,
  type Grant,
  type MaterialVersion,
  type RevocationReasonCode,
  type SourceSegment,
} from "../labels";
import { previewOriginalFile, type PreviewMaterialFile } from "../openOriginal";

type Props = {
  classId: string;
  materialVersionId: string;
  onBack: () => void;
  /** Opens the grant sub-screen ("Cấp quyền ›"). */
  onOpenGrant: () => void;
  /** Opens an affected plan draft after revoking this material (GS09). */
  onOpenPlan?: (planVersionId: string) => void;
  /** Tests pass a fake previewer so native File/preview is not required. */
  previewFile?: PreviewMaterialFile;
};

const STALE = "Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới.";

export function MaterialDetailScreen({
  classId,
  materialVersionId,
  onBack,
  onOpenGrant,
  onOpenPlan,
  previewFile = previewOriginalFile,
}: Props) {
  const versionQuery = useMaterialVersion(materialVersionId);
  const version = isLostAccess(versionQuery.error) ? undefined : versionQuery.data?.data;
  const isReview = version?.state === "REVIEW";
  const isReady = version?.state === "READY";

  const segmentsQuery = useSourceSegments(materialVersionId, isReview);
  const grantsQuery = useMaterialGrants(materialVersionId, isReady);

  type CombinedData = {
    revision: { data: MaterialVersion; etag: string };
    segments: SourceSegment[];
    grants: Grant[];
  };

  const combined = isReview
    ? combine<CombinedData>(
        [versionQuery, segmentsQuery],
        versionQuery.data && segmentsQuery.data
          ? { revision: versionQuery.data, segments: segmentsQuery.data, grants: [] }
          : undefined,
      )
    : isReady
      ? combine<CombinedData>(
          [versionQuery, grantsQuery],
          versionQuery.data && grantsQuery.data
            ? { revision: versionQuery.data, segments: [], grants: grantsQuery.data }
            : undefined,
        )
      : combine<CombinedData>(
          [versionQuery],
          versionQuery.data ? { revision: versionQuery.data, segments: [], grants: [] } : undefined,
        );

  const label = version ? MATERIAL_STATE_LABELS[version.state] : undefined;

  return (
    <QueryScreen
      title={version?.title ?? "Chi tiết học liệu"}
      subtitle={version ? materialSubtitle(version) : undefined}
      headerRight={label ? <StatusLabel {...label} /> : undefined}
      onBack={onBack}
      query={combined}
      placesStaleNotice
    >
      {(loaded, staleNotice) => (
        <DetailBody
          classId={classId}
          materialVersionId={materialVersionId}
          revision={loaded.revision}
          segments={loaded.segments}
          grants={loaded.grants}
          staleNotice={staleNotice}
          onReload={async () => {
            const vRes = await versionQuery.refetch();
            const extraRes =
              vRes.data?.data.state === "REVIEW"
                ? await segmentsQuery.refetch()
                : vRes.data?.data.state === "READY"
                  ? await grantsQuery.refetch()
                  : null;
            return !vRes.isError && !(extraRes?.isError ?? false);
          }}
          onBack={onBack}
          onOpenGrant={onOpenGrant}
          onOpenPlan={onOpenPlan}
          previewFile={previewFile}
        />
      )}
    </QueryScreen>
  );
}

function DetailBody({
  classId,
  materialVersionId,
  revision,
  segments,
  grants,
  staleNotice,
  onReload,
  onBack,
  onOpenGrant,
  onOpenPlan,
  previewFile,
}: {
  classId: string;
  materialVersionId: string;
  revision: { data: MaterialVersion; etag: string };
  segments: SourceSegment[];
  grants: readonly Grant[];
  staleNotice: React.ReactNode;
  onReload: () => Promise<boolean>;
  onBack: () => void;
  onOpenGrant: () => void;
  onOpenPlan?: (planVersionId: string) => void;
  previewFile: PreviewMaterialFile;
}) {
  const version = revision.data;
  const setUsability = useSetSourceSegmentUsability(materialVersionId);
  const markReady = useMarkMaterialReady(classId, materialVersionId);
  const revoke = useRevokeMaterial(classId, materialVersionId);
  const openOriginal = useOpenOriginal(previewFile);

  const [openSegmentId, setOpenSegmentId] = useState<string | null>(null);
  const [askingRevoke, setAskingRevoke] = useState(false);
  const [revokeReasonCode, setRevokeReasonCode] = useState<RevocationReasonCode>("OTHER");
  const [revokedPlanIds, setRevokedPlanIds] = useState<readonly string[] | null>(null);

  const reloadRef = useRef(onReload);
  useEffect(() => {
    reloadRef.current = onReload;
  });

  const notInReview =
    (setUsability.state === "failed" && setUsability.error?.code === "MATERIAL_NOT_IN_REVIEW") ||
    (markReady.state === "failed" && markReady.error?.code === "MATERIAL_NOT_IN_REVIEW");

  useEffect(() => {
    if (notInReview) void reloadRef.current();
  }, [notInReview]);

  const reloadAll = async () => {
    if (!(await onReload())) return;
    setUsability.reset();
    markReady.reset();
    revoke.reset();
    setRevokeReasonCode("OTHER");
    setAskingRevoke(false);
  };

  if (version.state === "REVIEW") {
    const lowTextPages = version.mediaType === "application/pdf" ? version.lowTextPages : [];
    const hasLowText = lowTextPages.length > 0;
    const activeReviewCmd = markReady.state !== "idle" ? markReady : setUsability;
    const stale =
      (setUsability.state === "failed" && setUsability.error?.kind === "stale") ||
      (markReady.state === "failed" && markReady.error?.kind === "stale");
    const noUsable = markReady.state === "failed" && markReady.error?.code === "NO_USABLE_SEGMENT";
    const busy = setUsability.state === "sending" || markReady.state === "sending";
    const blocked = busy || setUsability.state === "unknown" || markReady.state === "unknown" || stale;

    const originalSection = (
      <OriginalRow
        version={version}
        lowTextPages={lowTextPages}
        pending={openOriginal.isPending}
        error={openOriginal.error}
        onOpen={() => openOriginal.mutate(version)}
      />
    );

    return (
      <View style={styles.fill}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {staleNotice}
          <Notice
            tone="info"
            title="Xem lại văn bản trích xuất."
            message="Đọc từng đoạn, so với tệp gốc. Đoạn nào sai, nhất là công thức, thì đánh dấu không dùng. Cả tệp đọc sai thì quay lại và tải bản khác; bản này không xác nhận thì không ai dùng được."
          />

          {hasLowText ? (
            <>
              <Notice
                tone="warning"
                title={`${lowTextPages.length} trang gần như không có chữ`}
                message={`Trang ${formatPageList(lowTextPages)} có thể là ảnh scan nên không có trong đoạn nguồn dưới đây. Mở tệp gốc xem các trang này trước khi xác nhận; nội dung trên đó sẽ không dùng để soạn bài.`}
              />
              {originalSection}
            </>
          ) : null}

          <SectionHeader
            title="Đoạn nguồn"
            meta={`${version.segmentCount ?? segments.length} đoạn`}
          />

          {segments.length === 0 ? (
            <Notice tone="info" message="Không có đoạn văn bản nào được trích xuất." />
          ) : (
            <View style={styles.list}>
              {segments.map((segment) => (
                <SegmentCard
                  key={segment.id}
                  segment={segment}
                  disabled={blocked}
                  onOpen={() => setOpenSegmentId(segment.id)}
                  onToggle={(usable) => {
                    markReady.reset();
                    void setUsability.submit({ segmentId: segment.id, usable, etag: revision.etag });
                  }}
                />
              ))}
            </View>
          )}

          {hasLowText ? null : originalSection}
        </ScrollView>

        <StickyActionBar>
          {stale ? (
            <Notice
              tone="warning"
              message={STALE}
              action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void reloadAll()} />}
            />
          ) : noUsable ? (
            <Notice
              tone="danger"
              message="Không còn đoạn nguồn nào dùng được. Bật lại ít nhất một đoạn hoặc quay lại tải bản khác."
            />
          ) : activeReviewCmd.state !== "confirmed" ? (
            <CommandStatus command={activeReviewCmd} confirmedMessage="" />
          ) : null}
          <Button singleLine
            title="Xác nhận dùng nguồn ›"
            busy={markReady.state === "sending"}
            disabled={blocked}
            onPress={() => {
              setUsability.reset();
              void markReady.submit({ etag: revision.etag });
            }}
          />
        </StickyActionBar>

        <SegmentSheet segmentId={openSegmentId} onClose={() => setOpenSegmentId(null)} />
      </View>
    );
  }

  if (version.state === "READY") {
    const grantRows = groupMaterialGrants(grants, { includeOwnerFallback: true });
    const aiAudiences = new Set(grants.filter((g) => g.capability === "USE_AI").map((g) => g.audience));
    const hasAiGrant = aiAudiences.size > 0;
    const aiSummary = aiAudiences.has("OWNER")
      ? "Bạn (người tải) có thể dùng nguồn này để tạo nháp bằng AI."
      : "Nguồn này đã được cấp quyền dùng cho AI.";
    const stale = revoke.state === "failed" && revoke.error?.kind === "stale";
    const busy = revoke.state === "sending";
    const blocked = busy || revoke.state === "unknown" || stale;

    return (
      <View style={styles.fill}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {staleNotice}
          <SectionHeader title="Ai được dùng" meta={`${grantRows.length} người`} />
          <PaperCard style={styles.cardList}>
            {grantRows.map((row, index) => (
              <View key={row.key} style={[styles.grantRow, index < grantRows.length - 1 && styles.rowDivider]}>
                <View style={styles.successBadge}>
                  <Icon name="check_circle" color={colors.onPrimary} size={18} />
                </View>
                <View style={styles.grantBody}>
                  <Text style={styles.rowTitle}>{row.title}</Text>
                  <Text style={styles.rowSub}>{row.detail}</Text>
                </View>
              </View>
            ))}
          </PaperCard>

          <SectionHeader title="Dùng cho AI" />
          <PaperCard style={hasAiGrant ? styles.cardList : styles.mutedCard}>
            <View style={styles.grantRow}>
              <View style={hasAiGrant ? styles.successBadge : styles.neutralBadge}>
                <Icon
                  name={hasAiGrant ? "check" : "schedule"}
                  color={hasAiGrant ? colors.onPrimary : colors.textMuted}
                  size={18}
                />
              </View>
              <View style={styles.grantBody}>
                <Text style={styles.rowTitle}>
                  {hasAiGrant ? "Đã bật dùng cho AI" : "Chưa bật dùng cho AI"}
                </Text>
                <Text style={styles.rowSub}>
                  {hasAiGrant
                    ? aiSummary
                    : "Cần bấm “Cấp quyền ›” để bật quyền Dùng cho AI cho người tải nguồn. Soạn bài thủ công vẫn dùng được nguồn này."}
                </Text>
              </View>
            </View>
          </PaperCard>

          <Notice
            tone="warning"
            title="Thu hồi là thu hồi cả phiên bản."
            message="Không ai mở, tải hay dùng phiên bản này để soạn bài được nữa, và bài soạn đã công bố có dùng nó sẽ bị ẩn. Bản đã tải về máy trước đó thì không xóa được."
          />
        </ScrollView>

        <StickyActionBar>
          {stale ? (
            <Notice
              tone="warning"
              message={STALE}
              action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void reloadAll()} />}
            />
          ) : null}
          <View style={styles.readyActions}>
            <View style={styles.revokeWrap}>
              <Button singleLine
                variant="secondary"
                title="Thu hồi phiên bản"
                busy={busy && !askingRevoke}
                disabled={blocked}
                onPress={() => setAskingRevoke(true)}
              />
            </View>
            <View style={styles.grantWrap}>
              <Button singleLine title="Cấp quyền ›" disabled={blocked} onPress={onOpenGrant} />
            </View>
          </View>
        </StickyActionBar>

        <ConfirmSheet
          visible={askingRevoke}
          title="Thu hồi phiên bản này?"
          message="Không ai mở, tải hay dùng nguồn này để soạn bài được nữa, và bài soạn đã công bố có dùng nó sẽ bị ẩn. Bản đã tải về máy trước đó thì không xóa được."
          confirmTitle="Thu hồi phiên bản"
          busy={busy}
          confirmDisabled={revoke.state === "unknown" || stale}
          onConfirm={() => {
            void revoke.submit({ etag: revision.etag, reasonCode: revokeReasonCode }).then((res) => {
              if (res) {
                setRevokedPlanIds(res.data.affectedPlanVersionIds);
                setAskingRevoke(false);
              }
            });
          }}
          onCancel={() => {
            if (revoke.state !== "unknown") setRevokeReasonCode("OTHER");
            setAskingRevoke(false);
          }}
        >
          <View style={styles.reasonWrap}>
            <Text style={styles.rowTitle}>Lý do thu hồi</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Lý do thu hồi" style={styles.reasonList}>
              {REVOCATION_REASON_OPTIONS.map((option) => {
                const selected = revokeReasonCode === option.value;
                const reasonDisabled = busy || revoke.state === "unknown" || stale;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityLabel={option.label}
                    accessibilityState={{ checked: selected, disabled: reasonDisabled }}
                    disabled={reasonDisabled}
                    onPress={() => setRevokeReasonCode(option.value)}
                    style={[styles.reasonOption, selected && styles.reasonSelected, reasonDisabled && !selected && styles.reasonDisabled]}
                  >
                    {selected ? <Icon name="check" color={colors.onPrimary} size={16} /> : null}
                    <Text style={[styles.reasonText, selected && styles.reasonTextSelected]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          {stale ? (
            <Notice
              tone="warning"
              message={STALE}
              action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void reloadAll()} />}
            />
          ) : revoke.state !== "confirmed" ? (
            <CommandStatus command={revoke} confirmedMessage="" />
          ) : null}
        </ConfirmSheet>
      </View>
    );
  }

  if (version.state === "REVOKED") {
    const affectedPlanIds = revoke.result?.data.affectedPlanVersionIds ?? revokedPlanIds;
    return (
      <ScrollView contentContainerStyle={styles.scrollPlain}>
        {staleNotice}
        <Notice
          tone="danger"
          title="Đã thu hồi phiên bản này."
          message="Không ai mở, tải hay dùng nguồn này để soạn bài được nữa. Bài soạn đã công bố có dùng nguồn này bị ẩn cho tới khi bạn bỏ nguồn rồi công bố lại."
        />
        {affectedPlanIds && affectedPlanIds.length > 0 ? (
          <>
            <SectionHeader
              title="Bài soạn bị ảnh hưởng"
              meta={affectedPlanIds.length >= 200 ? "200+ bài" : `${affectedPlanIds.length} bài`}
            />
            <PaperCard style={styles.cardList}>
              {affectedPlanIds.map((planId, index) => (
                <Pressable
                  key={planId}
                  accessibilityRole="button"
                  accessibilityLabel={`Mở bài soạn bị ảnh hưởng ${index + 1}`}
                  disabled={!onOpenPlan}
                  onPress={() => onOpenPlan?.(planId)}
                  style={({ pressed }) => [
                    styles.affectedRow,
                    index < affectedPlanIds.length - 1 && styles.rowDivider,
                    pressed && onOpenPlan && styles.originalPressed,
                  ]}
                >
                  <View style={styles.grantBody}>
                    <Text style={styles.rowTitle}>Bài soạn #{index + 1}</Text>
                    <Text style={styles.rowSub}>Đã ẩn với phụ huynh · Cần bỏ nguồn rồi công bố lại</Text>
                  </View>
                  {onOpenPlan ? <Text style={styles.openText}>Mở ›</Text> : null}
                </Pressable>
              ))}
            </PaperCard>
            {affectedPlanIds.length >= 200 ? (
              <Notice tone="info" message="Đang hiển thị 200 bài đầu tiên và các bài khác bị ảnh hưởng." />
            ) : null}
          </>
        ) : affectedPlanIds !== null ? (
          <PaperCard style={styles.mutedCard}>
            <View style={styles.grantRow}>
              <View style={styles.neutralBadge}>
                <Icon name="info" color={colors.textMuted} size={18} />
              </View>
              <View style={styles.grantBody}>
                <Text style={styles.rowTitle}>Bài soạn bị ảnh hưởng</Text>
                <Text style={styles.rowSub}>Chưa có bài soạn nào dùng phiên bản học liệu này</Text>
              </View>
            </View>
          </PaperCard>
        ) : null}
        <PaperCard style={styles.mutedCard}>
          <View style={styles.grantRow}>
            <View style={styles.neutralBadge}>
              <Icon name="info" color={colors.textMuted} size={18} />
            </View>
            <View style={styles.grantBody}>
              <Text style={styles.rowTitle}>Tệp đã tải trước đó</Text>
              <Text style={styles.rowSub}>Bản phụ huynh đã tải về máy trước khi thu hồi không xóa được</Text>
            </View>
          </View>
        </PaperCard>
      </ScrollView>
    );
  }

  if (version.state === "FAILED") {
    return (
      <ScrollView contentContainerStyle={styles.scrollPlain}>
        {staleNotice}
        <Notice
          tone="danger"
          title="Không đọc được tệp này."
          message={failureReason(version.failureCode)}
          action={<Button singleLine variant="secondary" title="Quay lại kho học liệu" onPress={onBack} />}
        />
      </ScrollView>
    );
  }

  if (version.state === "UPLOADING" || version.state === "PROCESSING") {
    return (
      <ScrollView contentContainerStyle={styles.scrollPlain}>
        {staleNotice}
        <Notice
          tone="info"
          title="Đang xử lý học liệu."
          message="Hệ thống đang trích xuất văn bản. Kiểm tra lại sau giây lát."
          action={<Button singleLine variant="secondary" title="Kiểm tra lại" onPress={() => void reloadAll()} />}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollPlain}>
      {staleNotice}
      <Notice
        tone="info"
        message="Phiên bản học liệu này đã bị xóa."
        action={<Button singleLine variant="secondary" title="Quay lại kho học liệu" onPress={onBack} />}
      />
    </ScrollView>
  );
}

function SegmentCard({
  segment,
  disabled,
  onOpen,
  onToggle,
}: {
  segment: SourceSegment;
  disabled: boolean;
  onOpen: () => void;
  onToggle: (usable: boolean) => void;
}) {
  const usable = segment.usable;
  return (
    <View style={[paperCardStyle, styles.segmentCard, !usable && styles.segmentMuted]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Xem chi tiết ${segment.locator}`}
        style={styles.segmentOpen}
        onPress={onOpen}
      >
        <Text style={[styles.segmentQuote, !usable && styles.segmentQuoteMuted]}>{`“${segment.text}”`}</Text>
      </Pressable>
      <View style={styles.segmentFooter}>
        <Text style={styles.segmentLocator}>{segment.locator}</Text>
        <View style={styles.segmentActions}>
          {usable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Không dùng ${segment.locator}`}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => onToggle(false)}
              style={({ pressed }) => [styles.segmentAction, pressed && styles.segmentActionPressed]}
            >
              <Text style={[styles.segmentDisableText, disabled && styles.textDisabled]}>Không dùng</Text>
            </Pressable>
          ) : (
            <>
              <View style={styles.excludedPill}>
                <Text style={styles.excludedText}>Không dùng</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Dùng lại ${segment.locator}`}
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={() => onToggle(true)}
                style={({ pressed }) => [styles.segmentAction, pressed && styles.segmentActionPressed]}
              >
                <Text style={[styles.segmentEnableText, disabled && styles.textDisabled]}>Dùng lại</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

function OriginalRow({
  version,
  lowTextPages,
  pending,
  error,
  onOpen,
}: {
  version: MaterialVersion;
  lowTextPages: readonly number[];
  pending: boolean;
  error: Error | null;
  onOpen: () => void;
}) {
  const media = mediaLabel(version.mediaType) || "tệp";
  const subtitle =
    lowTextPages.length > 0
      ? `Xem bản PDF đúng phiên bản này, nhất là trang ${formatPageList(lowTextPages)}`
      : `Xem bản ${media} đúng phiên bản này để đối chiếu`;

  return (
    <View style={styles.originalWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Mở tệp gốc. ${subtitle}`}
        accessibilityState={{ disabled: pending, busy: pending }}
        disabled={pending}
        onPress={onOpen}
        style={({ pressed }) => [paperCardStyle, styles.originalCard, pressed && styles.originalPressed]}
      >
        <View style={styles.successBadge}>
          {pending ? (
            <ActivityIndicator accessibilityLabel="Đang mở tệp gốc" size="small" color={colors.success} />
          ) : (
            <Icon name="check_circle" color={colors.onPrimary} size={18} />
          )}
        </View>
        <View style={styles.grantBody}>
          <Text style={styles.rowTitle}>Mở tệp gốc</Text>
          <Text style={styles.rowSub}>{subtitle}</Text>
        </View>
        <Text style={styles.openText}>Mở ›</Text>
      </Pressable>
      {error ? <Notice tone="danger" message={originalErrorMessage(error)} /> : null}
    </View>
  );
}

function originalErrorMessage(error: Error): string {
  if (error instanceof ApiError) {
    if (error.kind === "forbidden") return "Bạn không còn quyền xem tệp gốc này.";
    if (error.kind === "not-found") return "Không tìm thấy tệp gốc này.";
    if (error.kind === "rate-limited") return "Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại.";
  }
  return "Không mở được tệp gốc. Kiểm tra kết nối rồi thử lại.";
}

function SegmentSheet({ segmentId, onClose }: { segmentId: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const segment = useSourceSegment(segmentId);
  return (
    <Modal visible={segmentId !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.modalFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.handle} />
          <Text accessibilityRole="header" style={styles.sheetTitle}>
            Chi tiết đoạn nguồn
          </Text>
          <QueryBody query={segment}>
            {(loaded) => (
              <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetBody}>
                <Text style={styles.segmentLocator}>{loaded.locator}</Text>
                <Text style={styles.segmentQuote}>{loaded.text}</Text>
              </ScrollView>
            )}
          </QueryBody>
          <Button singleLine variant="secondary" title="Đóng" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  scrollContent: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  scrollPlain: { gap: spacing.md, paddingBottom: spacing.lg },
  list: { gap: spacing.sm },
  cardList: { gap: 0, paddingVertical: spacing.xs },
  mutedCard: { backgroundColor: colors.surface, boxShadow: "none" },
  grantRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  successBadge: { width: 32, height: 32, borderRadius: radius.full, backgroundColor: colors.successStrong, alignItems: "center", justifyContent: "center" },
  neutralBadge: { width: 32, height: 32, borderRadius: radius.full, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  grantBody: { flex: 1, gap: 2 },
  rowTitle: { ...typography.rowTitle, color: colors.text },
  rowSub: { ...typography.meta, color: colors.textMuted },
  segmentCard: { padding: spacing.md, gap: spacing.sm },
  segmentMuted: { backgroundColor: colors.surface, boxShadow: "none" },
  segmentQuote: { ...typography.body, color: colors.text },
  segmentQuoteMuted: { color: colors.textMuted },
  segmentFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  segmentLocator: { ...typography.meta, color: colors.textMuted, flexShrink: 1 },
  segmentActions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  segmentOpen: { minHeight: minTouchSize, justifyContent: "center" },
  segmentAction: { minHeight: minTouchSize, minWidth: minTouchSize, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm, borderRadius: radius.sm },
  segmentActionPressed: { backgroundColor: colors.accentSurface },
  segmentDisableText: { ...typography.label, color: colors.text },
  segmentEnableText: { ...typography.label, color: colors.success },
  textDisabled: { color: colors.textMuted },
  excludedPill: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: radius.full, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.card },
  excludedText: { ...typography.meta, color: colors.textMuted },
  originalWrap: { gap: spacing.sm },
  originalCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, minHeight: minTouchSize },
  originalPressed: { backgroundColor: colors.surface },
  openText: { ...typography.label, color: colors.primary },
  readyActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  revokeWrap: { flexGrow: 1, flexBasis: 120 },
  grantWrap: { flexGrow: 1, flexBasis: 120 },
  reasonWrap: { gap: spacing.xs },
  reasonList: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  reasonOption: {
    flexGrow: 1,
    flexBasis: 132,
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  reasonSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  reasonDisabled: { backgroundColor: colors.surface },
  reasonText: { ...typography.meta, color: colors.text, flexShrink: 1, textAlign: "center" },
  reasonTextSelected: { ...typography.label, color: colors.onPrimary },
  affectedRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, minHeight: minTouchSize },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: `${colors.text}66` },
  modalFill: { flex: 1 },
  sheet: { gap: spacing.md, padding: spacing.md, maxHeight: "80%", borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.background },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: radius.full, backgroundColor: colors.border },
  sheetTitle: { ...typography.heading, color: colors.text },
  sheetScroll: { maxHeight: 320 },
  sheetBody: { gap: spacing.sm },
});
