import { TutorHeaderChip } from "@/features/tutor-profile/components/TutorHeaderChip";
// GS06 Kho học liệu của lớp (tab Học liệu) (UC10; FR-21, FR-22; INV-47). Thiết kế: docs/design/ui/screens/GS06.md
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { combine, useClass } from "@/features/classes/api";
import { Button } from "@/shared/ui/Button";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { SegmentTabs } from "@/shared/ui/SegmentTabs";
import { colors, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import { useMaterials } from "../api";
import {
  countActiveMaterials,
  failureReason,
  MAX_ACTIVE_MATERIALS,
  mediaLabel,
  readyRowSubtitle,
  type MaterialVersion,
} from "../labels";
import type { PickedMaterialFile } from "../pickFile";

type Props = {
  classId: string;
  onBack: () => void;
  /** Switches back to "Tổng quan lớp" (CL01). */
  onOverview: () => void;
  /** Opens GS06 upload form after the tutor picks a file. */
  onStartUpload: (file: PickedMaterialFile) => void;
  /** Opens GS07 for a material version (REVIEW, READY, FAILED, REVOKED). */
  onOpenVersion: (materialVersionId: string) => void;
  pickFile: () => Promise<PickedMaterialFile | null>;
};

const ROW_BADGES: Record<
  MaterialVersion["state"],
  { icon: IconName; color: string; surface: string; rightText: string; rightColor: string }
> = {
  UPLOADING: { icon: "progress_activity", color: colors.textMuted, surface: colors.surface, rightText: "Đang xử lý", rightColor: colors.textMuted },
  PROCESSING: { icon: "progress_activity", color: colors.textMuted, surface: colors.surface, rightText: "Đang xử lý", rightColor: colors.textMuted },
  REVIEW: { icon: "error", color: colors.onPrimary, surface: colors.primary, rightText: "Xem lại ›", rightColor: colors.primary },
  READY: { icon: "check_circle", color: colors.onPrimary, surface: colors.successStrong, rightText: "Sẵn sàng", rightColor: colors.success },
  FAILED: { icon: "error", color: colors.onPrimary, surface: colors.danger, rightText: "Lỗi ›", rightColor: colors.danger },
  REVOKED: { icon: "error", color: colors.onPrimary, surface: colors.danger, rightText: "Đã thu hồi", rightColor: colors.danger },
  DELETED: { icon: "error", color: colors.textMuted, surface: colors.surface, rightText: "Đã xóa", rightColor: colors.textMuted },
};

export function ClassMaterialsScreen({ classId, onBack, onOverview, onStartUpload, onOpenVersion, pickFile }: Props) {
  const cls = useClass(classId);
  const materials = useMaterials(classId);
  const [picking, setPicking] = useState(false);

  const data = cls.data && materials.data ? { cls: cls.data, items: materials.data } : undefined;

  const startPick = async () => {
    if (picking) return;
    setPicking(true);
    try {
      const file = await pickFile();
      if (file) onStartUpload(file);
    } finally {
      setPicking(false);
    }
  };

  return (
    <QueryScreen title="Học liệu của lớp" onBack={onBack} query={combine([cls, materials], data)} placesStaleNotice padded={false}
      header={<BrandHeader variant="editorial" title="Học liệu của lớp" titleSize={22} eyebrow="Lớp Toán 8 · đại số" right={<TutorHeaderChip />}
        action={data ? <Button singleLine title="Tải tệp" size="sm" disabled={data.cls.state === "ENDED" || countActiveMaterials(data.items) >= MAX_ACTIVE_MATERIALS || picking} busy={picking} onPress={() => void startPick()} /> : undefined} />}>
      {(loaded, staleNotice) => {
        const visible = loaded.items.filter((item) => item.state !== "DELETED");
        const activeCount = countActiveMaterials(loaded.items);
        const isEmpty = visible.length === 0;
        const ended = loaded.cls.state === "ENDED";
        const atLimit = activeCount >= MAX_ACTIVE_MATERIALS;
        const canUpload = !ended && !atLimit && !picking;

        return (
          <ScrollView
            contentContainerStyle={styles.content}
            refreshControl={
              <RefreshControl
                refreshing={materials.isRefetching}
                onRefresh={() => {
                  void cls.refetch();
                  void materials.refetch();
                }}
              />
            }
          >
            <SegmentTabs
              label="Mục trong lớp"
              tabs={[
                { key: "overview", label: "Tổng quan lớp" },
                { key: "materials", label: "Học liệu" },
              ]}
              selectedKey="materials"
              onSelect={(tab) => {
                if (tab === "overview") onOverview();
              }}
            />

            {staleNotice}

            {ended ? (
              <Notice tone="info" message="Lớp đã kết thúc. Không thể tải thêm học liệu mới." />
            ) : atLimit ? (
              <Notice
                tone="warning"
                title="Lớp đã có 20 học liệu đang dùng."
                message="Thu hồi bớt học liệu không còn dùng rồi tải tệp mới."
              />
            ) : null}

            <SectionHeader title="Học liệu của lớp" meta={`${activeCount}/20 đang dùng`} />

            {isEmpty ? (
              <Notice
                tone="info"
                title="Lớp chưa có học liệu."
                message="Tải PDF có văn bản hoặc DOCX, tối đa 10 MiB. Ảnh chụp hoặc bản quét không dùng được vì không có văn bản để trích nguồn."
                action={
                  ended ? undefined : (
                    <Button singleLine title="Tải tệp học liệu ›" disabled={!canUpload} busy={picking} onPress={() => void startPick()} />
                  )
                }
              />
            ) : (
              <>
                <PaperCard style={styles.listCard}>
                  {visible.map((item, index) => (
                    <MaterialRow
                      key={item.id}
                      item={item}
                      last={index === visible.length - 1}
                      onOpen={() => onOpenVersion(item.id)}
                    />
                  ))}
                </PaperCard>
                <Notice
                  tone="info"
                  title="Tải xong chưa phải là dùng được."
                  message="Sau khi tải, hệ thống trích xuất văn bản. Bạn xem lại đoạn nguồn rồi xác nhận thì học liệu mới dùng được để soạn bài."
                />
              </>
            )}
          </ScrollView>
        );
      }}
    </QueryScreen>
  );
}

function MaterialRow({ item, last, onOpen }: { item: MaterialVersion; last: boolean; onOpen: () => void }) {
  const badge = ROW_BADGES[item.state];
  const media = mediaLabel(item.mediaType) || "Tệp";
  let subtitle: string;
  switch (item.state) {
    case "REVIEW":
      subtitle = `${media} · Cần bạn xem lại văn bản trích xuất`;
      break;
    case "READY":
      subtitle = readyRowSubtitle(item);
      break;
    case "UPLOADING":
    case "PROCESSING":
      subtitle = `${media} · Đang trích xuất văn bản`;
      break;
    case "FAILED":
      subtitle = failureReason(item.failureCode);
      break;
    case "REVOKED":
      subtitle = `${media} · Bản ${item.version} · Đã thu hồi`;
      break;
    default:
      subtitle = `${media} · Bản ${item.version}`;
      break;
  }

  const interactive = item.state !== "UPLOADING" && item.state !== "PROCESSING" && item.state !== "DELETED";
  const body = (
    <View style={[styles.row, !last && styles.rowDivider]}>
      <View style={[styles.badge, { backgroundColor: badge.surface }]}>
        <Icon name={badge.icon} color={badge.color} size={18} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={[styles.rowSub, item.state === "FAILED" && styles.rowSubError]}>{subtitle}</Text>
      </View>
      <Text style={[styles.rowRight, { color: badge.rightColor }]}>{badge.rightText}</Text>
    </View>
  );

  if (!interactive) return body;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${subtitle}. ${badge.rightText}`}
      onPress={onOpen}
      style={({ pressed }) => [pressed && styles.rowPressed]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.section, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  headerText: { flex: 1, gap: spacing.xs / 2 },
  scope: { ...typography.label, color: colors.primary },
  heading: { ...typography.heading, color: colors.text },
  uploadButton: { alignSelf: "flex-start" },
  listCard: { gap: 0, paddingVertical: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: minTouchSize, paddingVertical: spacing.sm },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  rowPressed: { backgroundColor: colors.surface, borderRadius: radius.sm },
  badge: { width: 24, height: 24, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { ...typography.rowTitle, color: colors.text },
  rowSub: { ...typography.meta, color: colors.textMuted },
  rowSubError: { color: colors.danger },
  rowRight: { ...typography.micro },
});
