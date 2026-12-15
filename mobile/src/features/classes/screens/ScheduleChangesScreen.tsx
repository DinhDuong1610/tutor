// CL03 Danh sách đề nghị đổi, hủy và học bù (UC08; FR-20, FR-43; INV-15). Thiết kế: docs/design/ui/screens/CL03.md
import { formatDateTime } from "@tutorbridge/shared";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { formatWindowVietnam, remainingDuration } from "@/shared/form/dateTime";
import { Button } from "@/shared/ui/Button";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryBody } from "@/shared/ui/QueryScreen";
import { SegmentTabs } from "@/shared/ui/SegmentTabs";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useScheduleChanges } from "../api";
import { ClassScreenScope } from "../components/ClassScreenScope";
import { CHANGE_KIND_LABELS, CHANGE_REQUEST_STATE_LABELS, type ChangeRequest } from "../labels";
import type { Session } from "../weeks";

type Props = {
  classId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  onOpenRequest: (requestId: string) => void;
  onOpenSessions?: (classId: string) => void;
  onOtherChild?: () => void;
  onManageStudents?: () => void;
  now?: () => Date;
};

type FilterTab = "pending" | "all";

export function ScheduleChangesScreen({
  classId,
  role,
  onBack,
  onOpenRequest,
  onOpenSessions,
  onOtherChild,
  onManageStudents,
  now = () => new Date(),
}: Props) {
  const [tab, setTab] = useState<FilterTab>("pending");
  const changes = useScheduleChanges(classId);

  return (
    <ClassScreenScope
      title="Đổi, hủy và học bù"
      classId={classId}
      role={role}
      onBack={onBack}
      onOtherChild={onOtherChild}
      onManageStudents={onManageStudents}
    >
      {({ cls, sessions }) => {
        const items = changes.data?.pages.flatMap((page) => page.items) ?? [];
        const visible = tab === "pending" ? items.filter((item) => item.state === "PENDING") : items;
        const sessionById = new Map<string, Session>(sessions.map((s) => [s.id, s]));

        return (
          <View style={styles.body}>
            <Notice
              tone="info"
              message="Lịch buổi cũ vẫn giữ nguyên cho tới khi bên còn lại chấp thuận và hệ thống kiểm tra không trùng lịch của cả hai bên."
            />
            {cls.state === "ENDED" ? (
              <Notice tone="info" message="Lớp đã kết thúc. Không thể tạo đề nghị đổi lịch hoặc học bù mới." />
            ) : null}

            <SegmentTabs
              label="Lọc đề nghị đổi lịch"
              tabs={[
                { key: "pending", label: "Chờ phản hồi" },
                { key: "all", label: "Tất cả" },
              ]}
              selectedKey={tab}
              onSelect={setTab}
            />

            <QueryBody
              query={changes}
              empty={{
                when: () => tab === "all" && changes.data !== undefined && items.length === 0 && !changes.hasNextPage,
                message: "Lớp chưa có đề nghị đổi lịch hoặc học bù nào.",
                action:
                  cls.state !== "ENDED" && onOpenSessions ? (
                    <Button singleLine variant="secondary" title="Mở lịch lớp" onPress={() => onOpenSessions(classId)} />
                  ) : undefined,
              }}
            >
              {() => (
                <View style={styles.list}>
                  {visible.length === 0 ? (
                    <Notice
                      tone="info"
                      message={tab === "pending" ? "Hiện không có đề nghị nào đang chờ phản hồi." : "Chưa có đề nghị trong các trang đã tải."}
                      action={tab === "pending" ? (
                        <Button singleLine variant="secondary" title="Xem tất cả" onPress={() => setTab("all")} />
                      ) : undefined}
                    />
                  ) : (
                    <View style={styles.list}>
                      {visible.map((item) => (
                        <ChangeRequestCard
                          key={item.id}
                          item={item}
                          origin={sessionById.get(item.originalSessionId)}
                          now={now()}
                          onOpen={() => onOpenRequest(item.id)}
                        />
                      ))}
                    </View>
                  )}
                  {changes.hasNextPage ? (
                    <Button singleLine
                      variant="secondary"
                      title="Xem thêm"
                      busy={changes.isFetchingNextPage}
                      onPress={() => void changes.fetchNextPage()}
                    />
                  ) : null}
                </View>
              )}
            </QueryBody>
          </View>
        );
      }}
    </ClassScreenScope>
  );
}

function ChangeRequestCard({
  item,
  origin,
  now,
  onOpen,
}: {
  item: ChangeRequest;
  origin: Session | undefined;
  now: Date;
  onOpen: () => void;
}) {
  const status = CHANGE_REQUEST_STATE_LABELS[item.state];
  const pending = item.state === "PENDING";
  return (
    <PaperCard style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.kind}>{CHANGE_KIND_LABELS[item.kind]}</Text>
        <StatusLabel {...status} />
      </View>
      <Text style={styles.label}>
        {origin
          ? `Buổi gốc: Buổi ${origin.ordinal} · ${formatWindowVietnam(origin.during.start, origin.during.end)}`
          : "Buổi gốc thuộc lớp này"}
      </Text>
      {pending ? <Text style={styles.keepNote}>Lịch cũ đang giữ</Text> : null}
      <Text style={styles.value}>
        {`Đề xuất mới: ${formatWindowVietnam(item.proposedDuring.start, item.proposedDuring.end)}`}
      </Text>
      {pending ? (
        <Text style={styles.caption}>
          {`Hết hạn lúc ${formatDateTime(item.expiresAt)} (${remainingDuration(item.expiresAt, now)})`}
        </Text>
      ) : null}
      <Text style={styles.reason}>{item.reason}</Text>
      <LinkButton title="Xem chi tiết ›" align="start" onPress={onOpen} />
    </PaperCard>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.section },
  list: { gap: spacing.section },
  card: { gap: spacing.xs },
  topRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  kind: { ...typography.rowTitle, color: colors.text },
  label: { ...typography.meta, color: colors.textMuted },
  keepNote: { ...typography.label, color: colors.info },
  value: { ...typography.rowTitle, color: colors.text },
  caption: { ...typography.meta, color: colors.textMuted },
  reason: { ...typography.bodySm, color: colors.text },
});
