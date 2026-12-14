import type { UseQueryResult } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError } from "@/shared/api/errors";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { colors, spacing, typography } from "./theme";
import { TopAppBar } from "./TopAppBar";

const WEB_SCROLLBAR_STYLE_ID = "tb-hide-web-scrollbars";
const WEB_SCROLLBAR_CSS =
  "html,body,#root{scrollbar-width:none;-ms-overflow-style:none;}" +
  "html::-webkit-scrollbar,body::-webkit-scrollbar,#root::-webkit-scrollbar{display:none;width:0;height:0;}" +
  "*{scrollbar-width:none;-ms-overflow-style:none;}" +
  "*::-webkit-scrollbar{display:none;width:0;height:0;}";

type MinimalDomNode = { id?: string; textContent?: string | null; appendChild?(child: MinimalDomNode): void };
type MinimalDocument = {
  getElementById?(id: string): MinimalDomNode | null;
  createElement?(tag: string): MinimalDomNode;
  head?: MinimalDomNode | null;
};

/**
 * Hides native browser scrollbars on Expo web while keeping scrolling functional (report-2026-12-14-ui).
 * Idempotent and no-op on Android/iOS or SSR without `document`.
 */
export function useHideWebScrollbars() {
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const doc = (globalThis as { document?: MinimalDocument }).document;
    if (!doc?.head || !doc.createElement || !doc.getElementById) return;
    if (doc.getElementById(WEB_SCROLLBAR_STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = WEB_SCROLLBAR_STYLE_ID;
    style.textContent = WEB_SCROLLBAR_CSS;
    doc.head.appendChild?.(style);
  }, []);
}

/**
 * The part of a query result this frame reads. A `UseQueryResult` fits it; a screen that reads
 * several queries can combine them into one (GS01, `useQueries` with `combine`).
 */
export type QueryState<T> = Pick<UseQueryResult<T>, "isPending" | "isError" | "error"> & {
  data: T | undefined;
  refetch: () => unknown;
};

type Props<T> = {
  /** Shown as the screen heading. Put the screen code (PH02...) in a comment at the top of the screen file. */
  title: string;
  /** Shows a back button next to the title. */
  onBack?: () => void;
  /** Optional subtitle under the heading (e.g. GS07 material metadata). */
  subtitle?: string;
  /** Optional right accessory on the top bar (e.g. GS07 StatusLabel). */
  headerRight?: ReactNode;
  /** Optional custom header replacing `TopAppBar` (e.g. `BrandHeader` or `StepProgressHeader` in v2). */
  header?: ReactNode;
  /** Background tone forwarded to `TopAppBar`. */
  headerTone?: "default" | "hero";
  /** Horizontal/vertical screen padding around the frame (default `true`). */
  padded?: boolean;
  /** Wraps the body in a `ScrollView` with hidden scrollbars when `true` (default `false`). */
  scroll?: boolean;
  query: QueryState<T>;
  /** Shown when `isEmpty(data)` is true, for example "Chưa có hồ sơ con nào." */
  empty?: { when: (data: T) => boolean; message: string; action?: ReactNode };
  /**
   * Set when the screen places the stale-data warning itself, for example PH01 below the child
   * switcher as in the approved frame. `children` then gets the warning (or null) as its second
   * argument. The empty state still shows the warning on top.
   */
  placesStaleNotice?: boolean;
  children: (data: T, staleNotice: ReactNode) => ReactNode;
};

/**
 * Frame for a screen that reads data. It covers the required states (docs/design/03-man-hinh.md,
 * FR-37): loading, empty, system error with retry, lost access, not found, and stale data after a
 * failed refresh. A 401 is handled by the session (M3), so nothing is shown for it here. Also hides
 * scrollbars on Expo web so screens match the 390×844 mobile viewport.
 */
export function QueryScreen<T>({
  title,
  onBack,
  subtitle,
  headerRight,
  header,
  headerTone = "default",
  padded = true,
  scroll = false,
  query,
  empty,
  placesStaleNotice,
  children,
}: Props<T>) {
  useHideWebScrollbars();
  const body = (
    <QueryBody query={query} empty={empty} placesStaleNotice={placesStaleNotice}>
      {children}
    </QueryBody>
  );
  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.container, !padded && styles.unpadded]}>
        {header ?? <TopAppBar title={title} onBack={onBack} subtitle={subtitle} right={headerRight} tone={headerTone} />}
        {scroll ? (
          <ScrollView
            testID="query-screen-scroll"
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {body}
          </ScrollView>
        ) : (
          body
        )}
      </View>
    </SafeAreaView>
  );
}

/**
 * The states of `QueryScreen` without its frame, for a second query inside a screen, such as PH03's
 * needs below the child switcher, whose approved frames keep the switcher while the needs load or fail.
 */
export function QueryBody<T>({
  query,
  empty,
  placesStaleNotice,
  children,
}: Omit<Props<T>, "title" | "onBack" | "subtitle" | "headerRight" | "header" | "headerTone" | "padded" | "scroll">) {
  if (query.isPending) {
    return (
      <View style={styles.center} accessibilityLiveRegion="polite">
        <ActivityIndicator accessibilityLabel="Đang tải" color={colors.primary} />
        <Text style={styles.muted}>Đang tải…</Text>
      </View>
    );
  }
  // Lost access wins over data already loaded (INV-06, Codex review of #295): a refresh that answers 403 or 404
  // shows the approved state and drops the old content, never "Đang hiển thị dữ liệu đã tải trước đó."
  if (query.isError && (query.data === undefined || isLostAccess(query.error))) {
    return <LoadError error={query.error} retry={() => void query.refetch()} />;
  }
  const data = query.data as T;
  const staleNotice = query.isError ? (
    <Notice
      tone="warning"
      message="Không cập nhật được. Đang hiển thị dữ liệu đã tải trước đó."
      action={<Button variant="secondary" title="Thử lại" onPress={() => void query.refetch()} />}
    />
  ) : null;
  const isEmpty = empty !== undefined && empty.when(data);
  return (
    <>
      {placesStaleNotice && !isEmpty ? null : staleNotice}
      {isEmpty ? <Notice tone="info" message={empty.message} action={empty.action} /> : children(data, staleNotice)}
    </>
  );
}

/** 403 or 404 from the server: the reader may no longer see what was loaded before. */
export function isLostAccess(error: unknown): boolean {
  return error instanceof ApiError && (error.kind === "forbidden" || error.kind === "not-found");
}

function LoadError({ error, retry }: { error: Error | null; retry: () => void }) {
  if (error instanceof ApiError) {
    if ([409, 412, 422].includes(error.problem.status)) {
      return <Notice tone="warning" message={error.problem.title} action={<Button variant="secondary" title="Tải lại" onPress={retry} />} />;
    }
    switch (error.kind) {
      case "session-expired":
        return null;
      case "forbidden":
        return <Notice tone="danger" message="Bạn không còn quyền xem nội dung này." />;
      case "not-found":
        return <Notice tone="danger" message="Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem." />;
      case "rate-limited":
        return <Notice tone="warning" message="Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại." action={<Button variant="secondary" title="Thử lại" onPress={retry} />} />;
      default:
        break;
    }
  }
  return (
    <Notice
      tone="danger"
      message="Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại."
      action={<Button variant="secondary" title="Thử lại" onPress={retry} />}
    />
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, minHeight: 0, backgroundColor: colors.background },
  container: { flex: 1, minHeight: 0, padding: spacing.md, gap: spacing.md },
  unpadded: { padding: 0 },
  scrollContent: { gap: spacing.section, paddingBottom: spacing.lg },
  center: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  muted: { ...typography.body, color: colors.textMuted },
});
