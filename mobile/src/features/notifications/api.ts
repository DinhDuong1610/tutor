import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import type { components } from "@tutorbridge/api-client";
import { newIdempotencyKey } from "@tutorbridge/shared";
import { useEffect } from "react";
import { api } from "@/shared/api/client";
import { useCommand } from "@/shared/api/command";
import { call } from "@/shared/api/errors";

export type Notification = components["schemas"]["Notification"];
type NotificationPage = components["schemas"]["NotificationPage"];

export const NOTIFICATIONS_KEY = ["notifications"] as const;
/** maxItems of NotificationPage; COM01 "Dữ liệu xấu nhất" shows "Đang hiện 50 thông báo mới nhất." */
export const NOTIFICATIONS_PAGE_LIMIT = 50;

/** The signed-in member's inbox, newest first. The server takes the recipient from the session (TX30). */
export function useNotifications() {
  return useInfiniteQuery({
    queryKey: NOTIFICATIONS_KEY,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      call(
        api.GET("/me/notifications", {
          params: { query: { limit: NOTIFICATIONS_PAGE_LIMIT, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  });
}

/**
 * The newest unread notifications, at most `enough`, for "Thông báo mới" and the tab badge (#14 Q2, #205). The
 * contract has no unread filter or count, so the shared inbox reads its next pages, in order and one at a time,
 * until it holds `enough` unread ones or the cursor ends (Codex review of #297): a page of read ones never
 * hides an unread one behind it. COM01 shows the same pages.
 *
 * Undefined while that is not known yet, and whenever the current read failed, even with older pages cached
 * (INV-06 after a 403): nothing shows rather than a part or an old state.
 */
export function useUnreadNotifications(enough: number): Notification[] | undefined {
  const inbox = useNotifications();
  const { data, isError, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = inbox;
  const unread = (data?.pages ?? []).flatMap((page) => page.items).filter((notification) => !notification.read);
  const needMore = data !== undefined && !isError && unread.length < enough && hasNextPage;
  useEffect(() => {
    // A page that failed stops the reading, as listOffers (Codex, #277): no retry loop outside the read's backoff.
    if (needMore && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
  }, [needMore, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);
  if (data === undefined || isError || isFetchNextPageError || needMore) return undefined;
  return unread.slice(0, enough);
}

/**
 * markNotificationRead. The notification id travels in the input, so a retry after an unknown
 * outcome resends the same key for the same notification (INV-20). The list shows "Đã đọc" only
 * from the notification the server returns, never before it confirms (FR-37).
 */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  const command = useCommand((notificationId: string, key: string) =>
    call(
      api.POST("/notifications/{notificationId}/read", {
        params: { path: { notificationId }, header: { "Idempotency-Key": key } },
      }),
    ),
    { commandType: "MARK_NOTIFICATION_READ" },
  );
  const marked = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (marked) {
      // Replace the item in the pages already loaded, so the list keeps its place and "Xem thêm".
      queryClient.setQueryData<InfiniteData<NotificationPage, string | null>>(NOTIFICATIONS_KEY, (data) =>
        data === undefined
          ? data
          : {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                items: page.items.map((item) => (item.id === marked.id ? marked : item)),
              })),
            },
      );
    }
  }, [marked, queryClient]);
  return command;
}

/**
 * Sequentially marks a batch of loaded unread notifications as read using individual idempotency keys
 * and updates the cached notification list as each request is confirmed by the server.
 */
export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation<number, Error, readonly string[]>({
    mutationFn: async (notificationIds) => {
      let markedCount = 0;
      for (const notificationId of notificationIds) {
        const marked = await call(
          api.POST("/notifications/{notificationId}/read", {
            params: { path: { notificationId }, header: { "Idempotency-Key": newIdempotencyKey() } },
          }),
        );
        markedCount += 1;
        queryClient.setQueryData<InfiniteData<NotificationPage, string | null>>(NOTIFICATIONS_KEY, (data) =>
          data === undefined
            ? data
            : {
                ...data,
                pages: data.pages.map((page) => ({
                  ...page,
                  items: page.items.map((item) => (item.id === marked.id ? marked : item)),
                })),
              },
        );
      }
      return markedCount;
    },
    retry: false,
  });
}

export type NotificationTargetRef =
  | { kind: "scheduleChange"; id: string }
  | { kind: "lessonLog"; id: string }
  | { kind: "material"; id: string };

export type ResolvedNotificationTarget =
  | { kind: "scheduleChange"; classId: string; requestId: string }
  | { kind: "lessonLog"; classId: string; sessionId: string }
  | { kind: "material"; classId: string; materialVersionId: string };

/**
 * Resolves class/session routing context from a notification's target id while letting the server enforce
 * current authorization (AC-UC15-03) and letting QueryProvider catch 401 session expiration via MutationCache.
 */
export function useResolveNotificationTarget() {
  return useMutation<ResolvedNotificationTarget, Error, NotificationTargetRef>({
    mutationFn: async (target) => {
      switch (target.kind) {
        case "scheduleChange": {
          const data = await call(
            api.GET("/schedule-change-requests/{requestId}", {
              params: { path: { requestId: target.id } },
            }),
          );
          return { kind: "scheduleChange", classId: data.classId, requestId: data.id };
        }
        case "lessonLog": {
          const data = await call(
            api.GET("/lesson-log-versions/{logVersionId}", {
              params: { path: { logVersionId: target.id } },
            }),
          );
          return { kind: "lessonLog", classId: data.classId, sessionId: data.sessionId };
        }
        case "material": {
          const data = await call(
            api.GET("/material-versions/{materialVersionId}", {
              params: { path: { materialVersionId: target.id } },
            }),
          );
          return { kind: "material", classId: data.classId, materialVersionId: data.id };
        }
      }
    },
    retry: false,
  });
}
