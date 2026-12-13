// COM01 Hộp thông báo (UC15, FR-41, TX30). Thiết kế: docs/design/ui/screens/COM01.md
// Mở thông báo: đánh dấu đã đọc rồi tới CL01 (lớp), PH09/GS05 (đề nghị), CL03 (đổi lịch), CL05/CL04 (nhật ký) hoặc GS07 (học liệu).
import { formatDateTime } from "@tutorbridge/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/shared/api/errors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Notice } from "@/shared/ui/Notice";
import { QueryScreen, isLostAccess } from "@/shared/ui/QueryScreen";
import { colors, fonts, minTouchSize, radius, shadows, spacing, typography } from "@/shared/ui/theme";
import {
  useMarkNotificationRead,
  useNotifications,
  useResolveNotificationTarget,
  type Notification,
  type NotificationTargetRef,
} from "../api";
import { eventTitle, type InboxRole } from "../eventTitle";

const EMPTY = "Chưa có thông báo. Phản hồi đề nghị và lớp đã chốt sẽ hiện ở đây.";
const NO_ACCESS = "Bạn không còn quyền xem nội dung này.";

type Props = {
  role: InboxRole;
  /** CL01 of the class a notification is about; the server checks the reader's access again there. */
  onOpenClass?: (classId: string) => void;
  /** The offer a notification is about: PH09 for the parent, GS05 for the tutor; the server checks access again there too. */
  onOpenOffer?: (offerId: string) => void;
  /** CL03 schedule change detail of the request; classId is resolved from getScheduleChange. */
  onOpenScheduleChange?: (target: { classId: string; requestId: string }) => void;
  /** CL05 (parent) or CL04 (tutor) of the session whose lesson log version was notified. */
  onOpenLessonLog?: (target: { classId: string; sessionId: string }) => void;
  /** GS07 material detail for tutor extraction notifications. */
  onOpenMaterial?: (target: { classId: string; materialVersionId: string }) => void;
};

/** What a notification opens. */
export type Target =
  | { kind: "class"; id: string }
  | { kind: "offer"; id: string }
  | NotificationTargetRef;

/** The screen a notification leads to, or null for a target type the app does not open directly yet. */
export function targetOf(notification: Notification): Target | null {
  switch (notification.targetType) {
    case "CLASS":
      return { kind: "class", id: notification.targetId };
    // targetId of an OFFER notification is the offer's id, which PH09 and GS05 read with getOffer.
    case "OFFER":
      return { kind: "offer", id: notification.targetId };
    case "SCHEDULE_CHANGE":
      return { kind: "scheduleChange", id: notification.targetId };
    case "LESSON_LOG_VERSION":
      return { kind: "lessonLog", id: notification.targetId };
    case "MATERIAL_VERSION":
      return { kind: "material", id: notification.targetId };
    default:
      return null;
  }
}

type Handlers = Pick<
  Props,
  "onOpenClass" | "onOpenOffer" | "onOpenScheduleChange" | "onOpenLessonLog" | "onOpenMaterial"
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
  }
}

export function NotificationsScreen({
  role,
  onOpenClass,
  onOpenOffer,
  onOpenScheduleChange,
  onOpenLessonLog,
  onOpenMaterial,
}: Props) {
  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();
  const resolveTarget = useResolveNotificationTarget();
  // The notification of the last mark, so a retry after an unknown outcome goes to the same one.
  const [markedId, setMarkedId] = useState<string | null>(null);
  const [markedTarget, setMarkedTarget] = useState<Target | null>(null);
  const [pendingResolve, setPendingResolve] = useState<NotificationTargetRef | null>(null);

  const handlers: Handlers = {
    onOpenClass,
    onOpenOffer,
    onOpenScheduleChange,
    onOpenLessonLog,
    onOpenMaterial,
  };
  const opens = (notification: Notification) => {
    const target = targetOf(notification);
    return target !== null && hasHandler(target, handlers);
  };

  // Once the server confirms the mark, go on to its screen, once per confirmed mark. A mark that failed or is in
  // doubt stays here with its message and retry, as before (COM01.md: mark read, then open).
  const latestHandlers = useRef(handlers);
  useEffect(() => {
    latestHandlers.current = handlers;
  });

  const navigateResolved = useCallback((ref: NotificationTargetRef) => {
    setPendingResolve(ref);
    resolveTarget.mutate(ref, {
      onSuccess: (resolved) => {
        setPendingResolve(null);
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
    navigateResolved(target);
  }, [navigateResolved]);

  const confirmed = markRead.state === "confirmed";
  useEffect(() => {
    if (!confirmed || !markedTarget) return;
    const target = markedTarget;
    setMarkedTarget(null);
    openTarget(target);
  }, [confirmed, markedTarget, openTarget]);

  function open(notification: Notification) {
    resolveTarget.reset();
    setPendingResolve(null);
    const target = targetOf(notification);
    if (notification.read) {
      if (markRead.state === "unknown") markRead.reset();
      // Already read: nothing to mark, only the screen to open.
      if (target) openTarget(target);
      return;
    }
    if (markRead.state === "unknown") {
      if (notification.id === markedId) {
        void markRead.retry();
        return;
      }
      // Another notification is another command: it must not reuse the key kept for the retry,
      // which the server would reject as reused with a different payload (409).
      markRead.reset();
    }
    setMarkedId(notification.id);
    setMarkedTarget(target);
    void markRead.submit(notification.id);
  }

  // 403 or 404: not this member's notification or target any more (AC-UC15-03). Same words for both, so
  // nothing tells whether it exists (04-trang-thai-cau-chu.md).
  const lostAccess =
    (markRead.state === "failed" && isLostAccess(markRead.error)) ||
    (resolveTarget.isError && isLostAccess(resolveTarget.error));
  const resolveRateLimited =
    resolveTarget.isError && resolveTarget.error instanceof ApiError && resolveTarget.error.kind === "rate-limited";
  const busy = markRead.state === "sending" || resolveTarget.isPending;

  return (
    <QueryScreen
      title="Thông báo"
      query={notifications}
      empty={{ when: (data) => data.pages.every((page) => page.items.length === 0), message: EMPTY }}
    >
      {(data) => {
        const items = data.pages.flatMap((page) => page.items);
        return (
          <ScrollView contentContainerStyle={styles.list}>
            {lostAccess ? (
              <Notice tone="danger" message={NO_ACCESS} />
            ) : resolveTarget.isPending ? (
              <Notice tone="info" message="Đang mở nội dung…" />
            ) : resolveTarget.isError && !(resolveTarget.error instanceof ApiError && resolveTarget.error.kind === "session-expired") ? (
              <Notice
                tone={resolveRateLimited ? "warning" : "danger"}
                message={
                  resolveRateLimited
                    ? "Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại."
                    : "Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại."
                }
                action={
                  pendingResolve ? (
                    <Button variant="secondary" title="Thử lại" onPress={() => navigateResolved(pendingResolve)} />
                  ) : undefined
                }
              />
            ) : markRead.state === "confirmed" ? null : (
              // Sending, unknown outcome with a retry on the same key, or another failure.
              <CommandStatus command={markRead} confirmedMessage="" />
            )}
            {items.map((item) => (
              <NotificationItem
                key={item.id}
                notification={item}
                title={eventTitle(role, item.eventType)}
                opens={opens(item)}
                disabled={busy}
                onOpen={() => open(item)}
              />
            ))}
            {notifications.hasNextPage ? (
              <>
                <Text style={styles.muted}>Đang hiện {items.length} thông báo mới nhất.</Text>
                <Button
                  variant="secondary"
                  title="Xem thêm"
                  busy={notifications.isFetchingNextPage}
                  onPress={() => void notifications.fetchNextPage()}
                />
              </>
            ) : null}
          </ScrollView>
        );
      }}
    </QueryScreen>
  );
}

type ItemProps = { notification: Notification; title: string; opens: boolean; disabled: boolean; onOpen: () => void };

/**
 * Figma `NotificationItem`: unread has the tinted background, a dot, a heavier title and the words
 * "Chưa đọc", so the state never depends on colour alone. An unread item can be pressed to mark it read; a read
 * one only when it leads to a screen (CL01, PH09, GS05, CL03, CL04/CL05, GS07).
 */
function NotificationItem({ notification, title, opens, disabled, onOpen }: ItemProps) {
  const unread = !notification.read;
  const status = `${unread ? "Chưa đọc" : "Đã đọc"}, ${formatDateTime(notification.createdAt)}`;
  const content = (
    <>
      {unread ? <View style={styles.dot} /> : null}
      <View style={styles.text}>
        <Text style={[styles.title, unread && styles.titleUnread]}>{title}</Text>
        <Text style={styles.muted}>{status}</Text>
      </View>
    </>
  );

  if (!unread && !opens) {
    return (
      <View accessible accessibilityLabel={`${title}, ${status}`} style={styles.item}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${status}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onOpen}
      style={({ pressed }) => [styles.item, unread && styles.itemUnread, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, paddingBottom: spacing.md },
  // v2: each notification is a paper row (Figma 89:345, #278).
  item: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    minHeight: minTouchSize,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.card,
    boxShadow: shadows.paper,
  },
  // text on accentSurface: 12.26:1, textMuted 5.52:1.
  itemUnread: { backgroundColor: colors.accentSurface },
  // Not see-through when pressed (Đính, #192).
  pressed: { backgroundColor: colors.surface },
  // Centred on the first line of the title.
  dot: { width: spacing.sm, height: spacing.sm, marginTop: (typography.body.lineHeight - spacing.sm) / 2, borderRadius: radius.full, backgroundColor: colors.primary },
  text: { flex: 1, gap: spacing.xs },
  title: { ...typography.body, color: colors.text },
  titleUnread: { fontFamily: fonts.semiBold },
  muted: { ...typography.caption, color: colors.textMuted },
});
