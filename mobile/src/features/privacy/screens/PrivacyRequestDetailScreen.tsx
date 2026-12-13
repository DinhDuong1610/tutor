// COM04 Chi tiết theo dõi yêu cầu xóa dữ liệu (UC16; FR-42; AC-UC16-01–03; BR08, INV-62).
// Thiết kế: docs/design/ui/screens/COM04.md
import { formatDateTime } from "@tutorbridge/shared";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { usePrivacyRequest } from "../api";
import {
  PRIVACY_SCOPE_LABELS,
  PRIVACY_STATE_LABELS,
  PRIVACY_STORE_LABELS,
  PRIVACY_STORE_STATE_LABELS,
  shortPrivacyId,
  type PrivacyHold,
  type PrivacyRequest,
  type PrivacyStoreProgress,
} from "../labels";

type Props = {
  requestId: string;
  onBack: () => void;
};

export function PrivacyRequestDetailScreen({ requestId, onBack }: Props) {
  const query = usePrivacyRequest(requestId);
  const badge = query.data ? PRIVACY_STATE_LABELS[query.data.state] : undefined;

  return (
    <QueryScreen
      title={`Yêu cầu xóa #${shortPrivacyId(requestId)}`}
      headerRight={badge ? <StatusLabel {...badge} /> : undefined}
      onBack={onBack}
      query={query}
      placesStaleNotice
    >
      {(req, staleNotice) => (
        <ScrollView contentContainerStyle={styles.content}>
          {staleNotice}
          <RequestStatusNotice request={req} />

          <SectionHeader title="Thông tin yêu cầu" />
          <PaperCard style={styles.card}>
            <Field label="Mã theo dõi" value={req.id} />
            <Field label="Phạm vi" value={PRIVACY_SCOPE_LABELS[req.scope]} />
            <Field label="Mã đối tượng" value={req.subjectId} />
            <Field label="Gửi yêu cầu lúc" value={formatDateTime(req.requestedAt)} />
            <Field label="Chặn quyền lúc" value={formatDateTime(req.blockedAt)} />
            <Field label="Hạn kho hoạt động" value={formatDateTime(req.activeDueAt)} />
            <Field
              label="Hạn sao lưu mã hóa"
              value={req.backupExpiryAt ? formatDateTime(req.backupExpiryAt) : "Chưa có hoặc đã hết hạn"}
            />
          </PaperCard>

          {req.holds.length > 0 ? (
            <>
              <SectionHeader title="Dữ liệu giữ tối thiểu theo tranh chấp" />
              <View style={styles.list}>
                {req.holds.map((hold) => (
                  <HoldCard key={hold.id} hold={hold} />
                ))}
              </View>
            </>
          ) : null}

          <SectionHeader title="Tiến độ 6 kho dữ liệu" meta={`${req.stores.length} kho`} />
          <View style={styles.list}>
            {req.stores.map((store) => (
              <StoreCard key={store.store} progress={store} />
            ))}
          </View>

          <Notice
            tone="info"
            message="Bản đã tải về thiết bị bên ngoài trước khi thu hồi hoặc xóa không thể bị máy chủ xóa cưỡng chế."
          />
        </ScrollView>
      )}
    </QueryScreen>
  );
}

function RequestStatusNotice({ request }: { request: PrivacyRequest }) {
  const shortId = shortPrivacyId(request.id);
  const hasFailedStore = request.stores.some((s) => s.state === "FAILED");
  const hasHeldStore = request.holds.length > 0 || request.stores.some((s) => s.state === "HELD_MINIMAL");

  return (
    <View style={styles.list}>
      {request.state === "BLOCKED_PENDING_PURGE" || request.state === "PURGING" ? (
        <Notice
          tone="info"
          message={`Đã chặn quyền truy cập và ghi nhận yêu cầu #${shortId}. Hệ thống đang xóa dữ liệu trên các kho hoạt động (hạn dự kiến ${formatDateTime(request.activeDueAt)}).`}
        />
      ) : null}
      {request.state === "PARTIAL_FAILURE" || hasFailedStore ? (
        <Notice
          tone="warning"
          message="Một số kho chưa xóa xong và sẽ được bộ phận kỹ thuật xử lý tiếp. Quyền truy cập dữ liệu của bạn vẫn đang bị chặn."
        />
      ) : null}
      {hasHeldStore ? (
        <Notice
          tone="warning"
          message="Một phần dữ liệu tối thiểu đang được giữ tạm thời phục vụ giải quyết tranh chấp. Quyền truy cập người dùng vẫn bị chặn."
        />
      ) : null}
      {request.state === "ACTIVE_STORES_PURGED" ? (
        <Notice
          tone="success"
          message={`Đã xóa dữ liệu trên các kho hoạt động.${request.backupExpiryAt ? ` Bản sao lưu mã hóa hết hạn lúc ${formatDateTime(request.backupExpiryAt)}.` : ""}`}
        />
      ) : null}
      {request.state === "CLOSED" ? (
        <Notice
          tone="success"
          message="Yêu cầu xóa dữ liệu đã hoàn tất trên mọi kho và đã đóng."
        />
      ) : null}
    </View>
  );
}

function HoldCard({ hold }: { hold: PrivacyHold }) {
  return (
    <PaperCard style={styles.card}>
      <StatusLabel label="Giữ tối thiểu theo tranh chấp" tone="warning" icon="warning" />
      <Field label="Phạm vi giữ tối thiểu" value={hold.minimalScope} />
      <Field label="Lý do" value={hold.reason} />
      <Field label="Ngày rà lại" value={formatDateTime(hold.reviewAt)} />
      <Field label="Đã thông báo lúc" value={formatDateTime(hold.notifiedAt)} />
    </PaperCard>
  );
}

function StoreCard({ progress }: { progress: PrivacyStoreProgress }) {
  const status = PRIVACY_STORE_STATE_LABELS[progress.state];
  return (
    <PaperCard style={styles.card}>
      <View style={styles.storeRow}>
        <Text style={styles.storeName}>{PRIVACY_STORE_LABELS[progress.store]}</Text>
        <StatusLabel {...status} />
      </View>
      {progress.lastErrorCode ? (
        <Text style={styles.errorCode}>{`Mã lỗi: ${progress.lastErrorCode}`}</Text>
      ) : null}
    </PaperCard>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  list: { gap: spacing.sm },
  card: { gap: spacing.xs },
  storeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.xs,
  },
  storeName: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  errorCode: { ...typography.caption, color: colors.danger },
  field: { gap: 2 },
  label: { ...typography.caption, color: colors.textMuted },
  value: { ...typography.body, color: colors.text },
});
