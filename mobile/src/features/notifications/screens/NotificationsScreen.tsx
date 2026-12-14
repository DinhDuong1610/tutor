// COM01 Hộp thông báo (UC15, FR-41, TX30). Thiết kế v2: docs/design/ui/v2/screens.md (node 89:773, FK-16)
// Mở thông báo: đánh dấu đã đọc rồi tới CL01 (lớp), PH09/GS05 (đề nghị), CL03 (đổi lịch), CL05/CL04 (nhật ký),
// GS07 (học liệu), COM03 (hỗ trợ/quyền tạm) hoặc COM04 (yêu cầu xóa).
import { formatDateTime } from "@tutorbridge/shared";
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { notificationTileStyle } from "@/features/home/components/HomeInboxSection";
import { FilterChips, PaperSheet, SectionHeading, SheetDivider } from "@/features/home/components/v2Primitives";
import { formatInboxMeta, vietnamDayIndex } from "@/features/home/format";
import { ApiError } from "@/shared/api/errors";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { IconTileRow } from "@/shared/ui/IconTileRow";
import { Notice } from "@/shared/ui/Notice";
import { QueryScreen, isLostAccess } from "@/shared/ui/QueryScreen";
import { colors, fonts, minTouchSize, spacing, typography } from "@/shared/ui/theme";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useResolveNotificationTarget,
  type Notification,
  type NotificationTargetRef,
} from "../api";
import { eventDescription, eventTitle, type InboxRole } from "../eventTitle";

const EMPTY = "Chưa có thông báo. Phản hồi đề nghị và lớp đã chốt sẽ hiện ở đây.";
const NO_ACCESS = "Bạn không còn quyền xem nội dung này.";

type InboxFilter = "ALL" | "UNREAD" | "OFFER" | "CLASS";

type Props = {
  role: InboxRole;
  /** Optional `StudentChip` supplied by parent route for `BrandHeader`. */
  headerRight?: ReactNode;
  /** For deterministic day grouping in tests. */
  now?: Date;
  onOpenClass?: (classId: string) => void;
  onOpenOffer?: (offerId: string) => void;
  onOpenScheduleChange?: (target: { classId: string; requestId: string }) => void;
  onOpenLessonLog?: (target: { classId: string; sessionId: string }) => void;
  onOpenMaterial?: (target: { classId: string; materialVersionId: string }) => void;
  onOpenSupportCase?: (caseId: string) => void;
  onOpenSupportGrantRequest?: (grantRequestId: string) => void;
  onOpenPrivacyRequest?: (requestId: string) => void;
};

/** What a notification opens. */
export type Target =
  | { kind: "class"; id: string }
  | { kind: "offer"; id: string }
  | { kind: "supportCase"; id: string }
  | { kind: "supportGrantRequest"; id: string }
  | { kind: "privacyRequest"; id: string }
  | NotificationTargetRef;

/** The screen a notification leads to, or null for a target type the app does not open directly yet. */
export function targetOf(notification: Notification): Target | null {
  switch (notification.targetType) {
    case "CLASS":
      return { kind: "class", id: notification.targetId };
    case "OFFER":
      return { kind: "offer", id: notification.targetId };
    case "SCHEDULE_CHANGE":
      return { kind: "scheduleChange", id: notification.targetId };
    case "LESSON_LOG_VERSION":
      return { kind: "lessonLog", id: notification.targetId };
    case "MATERIAL_VERSION":
      return { kind: "material", id: notification.targetId };
    case "SUPPORT_CASE":
      return { kind: "supportCase", id: notification.targetId };
    case "SUPPORT_GRANT_REQUEST":
      return { kind: "supportGrantRequest", id: notification.targetId };
    case "PRIVACY_REQUEST":
      return { kind: "privacyRequest", id: notification.targetId };
    default:
      return null;
  }
}

type Handlers = Pick<
  Props,
  | "onOpenClass"
  | "onOpenOffer"
  | "onOpenScheduleChange"
  | "onOpenLessonLog"
  | "onOpenMaterial"
  | "onOpenSupportCase"
  | "onOpenSupportGrantRequest"
  | "onOpenPrivacyRequest"
>;

function hasHandler(target: Target, handlers: Handlers): boolean {
  switch (target.kind) {
    case "class":
      return handlers.onOpenClass !== undefined;
    case "offer":
      return handlers.onOpenOffer !== undefined;
    case "scheduleChange":
      return handlers.onOpenScheduleChange !== undefined;
    case "lessonLog":
      return handlers.onOpenLessonLog !== undefined;
    case "material":
      return handlers.onOpenMaterial !== undefined;
    case "supportCase":
      return handlers.onOpenSupportCase !== undefined;
    case "supportGrantRequest":
      return handlers.onOpenSupportGrantRequest !== undefined;
    case "privacyRequest":
      return handlers.onOpenPrivacyRequest !== undefined;
  }
}

function matchesFilter(item: Notification, filter: InboxFilter): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "UNREAD":
      return !item.read;
    case "OFFER":
      return item.targetType === "OFFER";
    case "CLASS":
      return (
        item.targetType === "CLASS" ||
        item.targetType === "SCHEDULE_CHANGE" ||
        item.targetType === "LESSON_LOG_VERSION" ||
        item.targetType === "MATERIAL_VERSION"
      );
  }
}

export function NotificationsScreen({
  role,
  headerRight,
  now = new Date(),
  onOpenClass,
  onOpenOffer,
  onOpenScheduleChange,
  onOpenLessonLog,
  onOpenMaterial,
  onOpenSupportCase,
  onOpenSupportGrantRequest,
  onOpenPrivacyRequest,
}: Props) {
  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const resolveTarget = useResolveNotificationTarget();
  const [filter, setFilter] = useState<InboxFilter>("ALL");
  const [markedId, setMarkedId] = useState<string | null>(null);
  const markedTargetRef = useRef<Target | null>(null);

  const handlers: Handlers = {
    onOpenClass,
    onOpenOffer,
    onOpenScheduleChange,
    onOpenLessonLog,
    onOpenMaterial,
    onOpenSupportCase,
    onOpenSupportGrantRequest,
    onOpenPrivacyRequest,
  };
  const opens = (notification: Notification) => {
    const target = targetOf(notification);
    return target !== null && hasHandler(target, handlers);
  };

  const latestHandlers = useRef(handlers);
  useEffect(() => {
    latestHandlers.current = handlers;
  });

  const navigateResolved = useCallback((ref: NotificationTargetRef) => {
    resolveTarget.mutate(ref, {
      onSuccess: (resolved) => {
        switch (resolved.kind) {
          case "scheduleChange":
            latestHandlers.current.onOpenScheduleChange?.({
              classId: resolved.classId,
              requestId: resolved.requestId,
            });
            break;
          case "lessonLog":
            latestHandlers.current.onOpenLessonLog?.({
              classId: resolved.classId,
              sessionId: resolved.sessionId,
            });
            break;
          case "material":
            latestHandlers.current.onOpenMaterial?.({
              classId: resolved.classId,
              materialVersionId: resolved.materialVersionId,
            });
            break;
        }
      },
    });
  }, [resolveTarget]);

  const openTarget = useCallback((target: Target) => {
    if (!hasHandler(target, latestHandlers.current)) return;
    if (target.kind === "class") {
      latestHandlers.current.onOpenClass?.(target.id);
      return;
    }
    if (target.kind === "offer") {
      latestHandlers.current.onOpenOffer?.(target.id);
      return;
    }
    if (target.kind === "supportCase") {
      latestHandlers.current.onOpenSupportCase?.(target.id);
      return;
    }
    if (target.kind === "supportGrantRequest") {
      latestHandlers.current.onOpenSupportGrantRequest?.(target.id);
      return;
    }
    if (target.kind === "privacyRequest") {
      latestHandlers.current.onOpenPrivacyRequest?.(target.id);
      return;
    }
    navigateResolved(target);
  }, [navigateResolved]);

  const confirmed = markRead.state === "confirmed";
  useEffect(() => {
    if (!confirmed) return;
    const target = markedTargetRef.current;
    if (!target) return;
    markedTargetRef.current = null;
    openTarget(target);
  }, [confirmed, openTarget]);

  function open(notification: Notification) {
    resolveTarget.reset();
    markAllRead.reset();
    const target = targetOf(notification);
    if (notification.read) {
      markedTargetRef.current = null;
      if (markRead.state === "unknown") markRead.reset();
      if (target) openTarget(target);
      return;
    }
    if (markRead.state === "unknown") {
      if (notification.id === markedId) {
        markedTargetRef.current = target;
        void markRead.retry();
        return;
      }
      markRead.reset();
    }
    setMarkedId(notification.id);
    markedTargetRef.current = target;
    void markRead.submit(notification.id);
  }

  const allItems = notifications.data?.pages.flatMap((page) => page.items) ?? [];
  const unreadIds = allItems.filter((item) => !item.read).map((item) => item.id);
  const unreadCount = unreadIds.length;
  const busy = markRead.state === "sending" || resolveTarget.isPending || markAllRead.isPending;

  const lostAccess =
    (markRead.state === "failed" && isLostAccess(markRead.error)) ||
    (resolveTarget.isError && isLostAccess(resolveTarget.error)) ||
    (markAllRead.isError && isLostAccess(markAllRead.error));
  const resolveRateLimited =
    resolveTarget.isError && resolveTarget.error instanceof ApiError && resolveTarget.error.kind === "rate-limited";

  return (
    <QueryScreen
      title="Thông báo"
      padded={false}
      query={notifications}
      empty={{ when: (data) => data.pages.every((page) => page.items.length === 0), message: EMPTY }}
      header={
        <View style={styles.headerBlock}>
          <BrandHeader
            variant="editorial"
            titleSize={23}
            right={headerRight}
            title="Thông báo"
            action={
              unreadCount > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đánh dấu đã đọc"
                  accessibilityState={{ disabled: busy }}
                  disabled={busy}
                  onPress={() => markAllRead.mutate(unreadIds)}
                  style={({ pressed }) => [styles.markAllTouch, pressed && { opacity: 0.7 }]}
                >
                  <Text style={[styles.markAllText, busy && { color: colors.textMuted }]}>Đánh dấu đã đọc</Text>
                </Pressable>
              ) : undefined
            }
          />
          {allItems.length > 0 ? (
            <View style={styles.filterWrap}>
              <FilterChips
                value={filter}
                onChange={setFilter}
                idleTone="muted"
                accessibilityLabel="Lọc thông báo"
                options={[
                  { key: "ALL", label: "Tất cả" },
                  { key: "UNREAD", label: unreadCount > 0 ? `Chưa đọc (${unreadCount})` : "Chưa đọc" },
                  { key: "OFFER", label: "Đề nghị" },
                  { key: "CLASS", label: "Lớp học" },
                ]}
              />
            </View>
          ) : null}
        </View>
      }
    >
      {(data) => {
        const items = data.pages.flatMap((page) => page.items);
        const filtered = items.filter((item) => matchesFilter(item, filter));
        const todayDay = vietnamDayIndex(now);
        const todayItems = filtered.filter((item) => vietnamDayIndex(item.createdAt) === todayDay);
        const earlierItems = filtered.filter((item) => vietnamDayIndex(item.createdAt) < todayDay);
        const todayUnread = todayItems.filter((item) => !item.read).length;
        const retryRef = resolveTarget.variables;

        return (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
            {lostAccess ? (
              <Notice tone="danger" message={NO_ACCESS} />
            ) : resolveTarget.isPending ? (
              <Notice tone="info" message="Đang mở nội dung…" />
            ) : markAllRead.isPending ? (
              <Notice tone="info" message="Đang đánh dấu đã đọc…" />
            ) : markAllRead.isError ? (
              <Notice
                tone="danger"
                message="Không đánh dấu được tất cả thông báo. Vui lòng thử lại."
                action={<Button variant="secondary" size="sm" title="Thử lại" onPress={() => markAllRead.mutate(unreadIds)} />}
              />
            ) : resolveTarget.isError && !(resolveTarget.error instanceof ApiError && resolveTarget.error.kind === "session-expired") ? (
              <Notice
                tone={resolveRateLimited ? "warning" : "danger"}
                message={
                  resolveRateLimited
                    ? "Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại."
                    : "Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại."
                }
                action={
                  retryRef ? (
                    <Button variant="secondary" title="Thử lại" onPress={() => navigateResolved(retryRef)} />
                  ) : undefined
                }
              />
            ) : markRead.state === "confirmed" ? null : (
              <CommandStatus command={markRead} confirmedMessage="" />
            )}

            {filtered.length === 0 ? (
              <Notice
                tone="info"
                message="Không có thông báo nào trong mục này."
                action={<Button variant="secondary" size="sm" title="Xem tất cả" onPress={() => setFilter("ALL")} />}
              />
            ) : null}

            {todayItems.length > 0 ? (
              <View style={styles.group}>
                <SectionHeading
                  label="HÔM NAY"
                  accessibilityLabel="Hôm nay"
                  right={todayUnread > 0 ? { kind: "badge", text: `${todayUnread} mới`, tone: "accent" } : undefined}
                />
                <NotificationGroupSheet
                  items={todayItems}
                  role={role}
                  now={now}
                  busy={busy}
                  opens={opens}
                  onOpen={open}
                />
              </View>
            ) : null}

            {earlierItems.length > 0 ? (
              <View style={styles.group}>
                <SectionHeading label="TRƯỚC ĐÓ" accessibilityLabel="Trước đó" />
                <NotificationGroupSheet
                  items={earlierItems}
                  role={role}
                  now={now}
                  busy={busy}
                  opens={opens}
                  onOpen={open}
                />
              </View>
            ) : null}

            {notifications.hasNextPage ? (
              <View style={styles.more}>
                <Text style={styles.muted}>Đang hiện {items.length} thông báo mới nhất.</Text>
                <Button
                  variant="secondary"
                  title="Xem thêm"
                  busy={notifications.isFetchingNextPage}
                  onPress={() => void notifications.fetchNextPage()}
                />
              </View>
            ) : null}
          </ScrollView>
        );
      }}
    </QueryScreen>
  );
}

function NotificationGroupSheet({
  items,
  role,
  now,
  busy,
  opens,
  onOpen,
}: {
  items: Notification[];
  role: InboxRole;
  now: Date;
  busy: boolean;
  opens: (n: Notification) => boolean;
  onOpen: (n: Notification) => void;
}) {
  return (
    <PaperSheet>
      {items.map((item, index) => {
        const unread = !item.read;
        const title = eventTitle(role, item.eventType);
        const status = `${unread ? "Chưa đọc" : "Đã đọc"}, ${formatDateTime(item.createdAt)}`;
        const { icon, tileTone } = notificationTileStyle(item.eventType);
        const canPress = unread || opens(item);
        return (
          <Fragment key={item.id}>
            {index > 0 ? <SheetDivider /> : null}
            <IconTileRow
              icon={icon}
              tileTone={tileTone}
              title={title}
              subtitle={eventDescription(item.eventType)}
              meta={formatInboxMeta(item.createdAt, now)}
              unread={unread}
              disabled={busy}
              accessibilityLabel={`${title}, ${status}`}
              onPress={canPress ? () => onOpen(item) : undefined}
            />
          </Fragment>
        );
      })}
    </PaperSheet>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    backgroundColor: colors.background,
    gap: 6,
    paddingBottom: 6,
  },
  filterWrap: {
    paddingHorizontal: spacing.md,
  },
  markAllTouch: {
    minHeight: minTouchSize,
    minWidth: minTouchSize,
    justifyContent: "center",
    alignItems: "flex-end",
  },
  markAllText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 16,
    color: colors.primary,
  },
  list: {
    paddingTop: 10,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    gap: 12,
  },
  group: { gap: spacing.sm },
  more: { gap: spacing.sm, paddingTop: spacing.xs },
  muted: { ...typography.caption, color: colors.textMuted },
});
