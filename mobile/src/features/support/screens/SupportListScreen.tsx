// COM02 Danh sách yêu cầu hỗ trợ (UC14; FR-40, FR-37; AC-UC14-03; INV-01, INV-06, INV-81).
// Thiết kế: docs/design/ui/screens/COM02.md
import { formatDateTime } from "@tutorbridge/shared";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import { paperCardStyle } from "@/shared/ui/PaperCard";
import { QueryBody } from "@/shared/ui/QueryScreen";
import { SegmentTabs } from "@/shared/ui/SegmentTabs";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { TopAppBar } from "@/shared/ui/TopAppBar";
import { colors, minTouchSize, spacing, typography } from "@/shared/ui/theme";
import { usePendingGrantRequests, useSupportCases } from "../api";
import {
  CASE_FILTER_TABS,
  CASE_STATE_LABELS,
  GRANT_REQUEST_STATE_LABELS,
  matchesCaseFilter,
  shortSupportId,
  SUPPORT_SECTION_TABS,
  type CaseFilterTab,
  type SupportCase,
  type SupportGrantRequestView,
  type SupportSectionTab,
} from "../labels";

type Props = {
  role: "PARENT" | "TUTOR";
  initialTab?: SupportSectionTab;
  onBack: () => void;
  /** Opens COM03 create form (`/support/new`). */
  onCreateCase?: () => void;
  /** Opens COM03 case detail (`/support/[caseId]`). */
  onOpenCase?: (caseId: string) => void;
  /** Opens COM03 temporary access request detail (`/support/grant-requests/[grantRequestId]`). */
  onOpenGrantRequest?: (grantRequestId: string) => void;
};

export function SupportListScreen({
  role,
  initialTab = "cases",
  onBack,
  onCreateCase,
  onOpenCase,
  onOpenGrantRequest,
}: Props) {
  const [sectionTab, setSectionTab] = useState<SupportSectionTab>(initialTab);
  const [filter, setFilter] = useState<CaseFilterTab>("all");

  const casesQuery = useSupportCases();
  // Tutors frequently own class materials and receive 24h access requests from support (DECISIONS: tab in COM02).
  // Parents can also switch to the grants tab if they uploaded a material, loading on demand.
  const grantsQuery = usePendingGrantRequests(role === "TUTOR" || sectionTab === "grants");

  const pendingGrantCount =
    grantsQuery.data?.pages.reduce((total, page) => total + page.items.length, 0) ?? 0;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <View style={styles.headerArea}>
          <TopAppBar title="Yêu cầu hỗ trợ" onBack={onBack} />
          <SegmentTabs
            label="Danh mục hỗ trợ"
            tabs={SUPPORT_SECTION_TABS}
            selectedKey={sectionTab}
            onSelect={setSectionTab}
          />
        </View>

        {sectionTab === "cases" ? (
          <View style={styles.bodyWrap}>
            <View style={styles.contentWrap}>
              <QueryBody query={casesQuery}>
                {(data) => {
                  const allCases = data.pages.flatMap((page) => page.items);
                  const visibleCases = allCases.filter((item) => matchesCaseFilter(item.state, filter));
                  return (
                    <ScrollView
                      contentContainerStyle={styles.scrollContent}
                      refreshControl={
                        <RefreshControl
                          refreshing={casesQuery.isRefetching}
                          onRefresh={() => {
                            void casesQuery.refetch();
                            if (role === "TUTOR") void grantsQuery.refetch();
                          }}
                        />
                      }
                    >
                      {role === "TUTOR" && pendingGrantCount > 0 ? (
                        <Notice
                          tone="info"
                          message={`Bạn có ${pendingGrantCount} yêu cầu quyền tạm xem học liệu đang chờ duyệt.`}
                          action={
                            <Button
                              variant="secondary"
                              title="Xem yêu cầu ›"
                              onPress={() => setSectionTab("grants")}
                            />
                          }
                        />
                      ) : null}

                      <SegmentTabs
                        label="Lọc trạng thái vụ việc"
                        tabs={CASE_FILTER_TABS}
                        selectedKey={filter}
                        onSelect={setFilter}
                      />

                      {allCases.length === 0 ? (
                        <Notice
                          tone="info"
                          message="Bạn chưa có yêu cầu hỗ trợ nào. Nếu gặp sự cố về lớp học, lịch học hoặc quyền dữ liệu, hãy tạo yêu cầu để đội ngũ hỗ trợ tiếp nhận."
                        />
                      ) : visibleCases.length === 0 ? (
                        <Notice tone="info" message="Không có yêu cầu nào ở trạng thái đang chọn." />
                      ) : (
                        <View style={styles.list}>
                          {visibleCases.map((item) => (
                            <SupportCaseCard
                              key={item.id}
                              item={item}
                              onPress={() => onOpenCase?.(item.id)}
                            />
                          ))}
                        </View>
                      )}

                      {casesQuery.hasNextPage ? (
                        <Button
                          variant="secondary"
                          title="Xem thêm"
                          busy={casesQuery.isFetchingNextPage}
                          onPress={() => void casesQuery.fetchNextPage()}
                        />
                      ) : null}
                    </ScrollView>
                  );
                }}
              </QueryBody>
            </View>
            <StickyActionBar>
              <Button title="Tạo yêu cầu hỗ trợ ›" onPress={() => onCreateCase?.()} />
            </StickyActionBar>
          </View>
        ) : (
          <View style={styles.contentWrap}>
            <QueryBody query={grantsQuery}>
              {(data) => {
                const grantViews = data.pages.flatMap((page) => page.items);
                return (
                  <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                      <RefreshControl
                        refreshing={grantsQuery.isRefetching}
                        onRefresh={() => void grantsQuery.refetch()}
                      />
                    }
                  >
                    <Notice
                      tone="info"
                      message="Chỉ chủ sở hữu học liệu mới có quyền duyệt cấp quyền tạm xem bản gốc (tối đa 24 giờ, không tải hàng loạt, không dùng AI)."
                    />

                    {grantViews.length === 0 ? (
                      <Notice
                        tone="info"
                        message="Chưa có yêu cầu quyền tạm xem học liệu nào đang chờ bạn duyệt."
                      />
                    ) : (
                      <View style={styles.list}>
                        {grantViews.map((view) => (
                          <GrantRequestCard
                            key={view.request.id}
                            view={view}
                            onPress={() => onOpenGrantRequest?.(view.request.id)}
                          />
                        ))}
                      </View>
                    )}

                    {grantsQuery.hasNextPage ? (
                      <Button
                        variant="secondary"
                        title="Xem thêm"
                        busy={grantsQuery.isFetchingNextPage}
                        onPress={() => void grantsQuery.fetchNextPage()}
                      />
                    ) : null}
                  </ScrollView>
                );
              }}
            </QueryBody>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function SupportCaseCard({ item, onPress }: { item: SupportCase; onPress: () => void }) {
  const stateLabel = CASE_STATE_LABELS[item.state];
  const shortId = shortSupportId(item.id);
  const createdText = formatDateTime(item.createdAt);
  const updatedDiffers = item.updatedAt !== item.createdAt;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mã ${shortId}, ${item.category}, ${stateLabel.label}, Tạo lúc ${createdText}`}
      onPress={onPress}
      style={({ pressed }) => [paperCardStyle, styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.code}>{`Mã #${shortId}`}</Text>
        <StatusLabel {...stateLabel} />
      </View>
      <Text style={styles.category}>{item.category}</Text>
      <Text style={styles.meta}>
        {updatedDiffers
          ? `Tạo lúc ${createdText} · Cập nhật ${formatDateTime(item.updatedAt)}`
          : `Tạo lúc ${createdText}`}
      </Text>
      {item.relatedClassId ? (
        <Text style={styles.meta}>{`Lớp liên quan #${shortSupportId(item.relatedClassId)}`}</Text>
      ) : null}
      <Text numberOfLines={3} style={styles.description}>
        {item.description}
      </Text>
      {item.resolution ? (
        <View style={styles.resolutionBox}>
          <Text numberOfLines={2} style={styles.resolutionText}>
            {`Kết quả: ${item.resolution}`}
          </Text>
        </View>
      ) : null}
      <Text style={styles.cardLink}>Xem chi tiết ›</Text>
    </Pressable>
  );
}

function GrantRequestCard({ view, onPress }: { view: SupportGrantRequestView; onPress: () => void }) {
  const { request } = view;
  const stateLabel = GRANT_REQUEST_STATE_LABELS[request.state];
  const shortId = shortSupportId(request.id);
  const untilText = formatDateTime(request.requestedUntil);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Yêu cầu quyền tạm #${shortId}, ${stateLabel.label}, hạn đề nghị ${untilText}`}
      onPress={onPress}
      style={({ pressed }) => [paperCardStyle, styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.code}>{`Yêu cầu #${shortId}`}</Text>
        <StatusLabel {...stateLabel} />
      </View>
      <Text style={styles.category}>Chỉ xem bản gốc (VIEW_ORIGINAL)</Text>
      <Text style={styles.meta}>
        {`Học liệu #${shortSupportId(request.materialVersionId)} · Vụ việc #${shortSupportId(request.caseId)}`}
      </Text>
      <Text style={styles.meta}>{`Hạn đề nghị: ${untilText}`}</Text>
      <Text numberOfLines={3} style={styles.description}>
        {request.purpose}
      </Text>
      <Text style={styles.cardLink}>Xem & quyết định ›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  screen: { flex: 1 },
  headerArea: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.md },
  bodyWrap: { flex: 1 },
  contentWrap: { flex: 1, paddingHorizontal: spacing.md },
  scrollContent: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  list: { gap: spacing.sm },
  card: { gap: spacing.xs, padding: spacing.md, minHeight: minTouchSize },
  pressed: { backgroundColor: colors.surface },
  cardHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.xs,
  },
  code: { ...typography.label, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  category: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
  description: { ...typography.body, color: colors.text },
  resolutionBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    paddingTop: spacing.xs,
  },
  resolutionText: { ...typography.caption, color: colors.success },
  cardLink: { ...typography.label, color: colors.primary, paddingTop: spacing.xs },
});
