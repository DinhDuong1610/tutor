import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError } from "@/shared/api/errors";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { TopAppBar } from "@/shared/ui/TopAppBar";
import { colors, spacing } from "@/shared/ui/theme";

/** A rejected read is a business state, not a broken connection. Never expose stale plan content. */
export function PlanningQueryScreen<T>(
  props: ComponentProps<typeof QueryScreen<T>>,
) {
  const error = props.query.error;
  if (
    props.query.isError &&
    error instanceof ApiError &&
    error.problem.status === 409
  ) {
    const message =
      error.code === "SOURCE_REVOKED" ||
      error.code === "SOURCE_SEGMENT_NOT_USABLE"
        ? "Nguồn của bản soạn đã bị thu hồi hoặc không còn dùng được. Quay lại soạn bài để chọn nguồn khác."
        : "Bản soạn hiện chưa thể mở ở trạng thái này. Tải lại để kiểm tra phiên bản và quyền nguồn mới nhất.";
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.body}>
          <TopAppBar title="Bản soạn buổi học" onBack={props.onBack} />
          <Notice
            tone="warning"
            title="Chưa thể mở bản soạn"
            message={message}
            action={
              <Button
                singleLine
                title="Tải lại"
                variant="secondary"
                onPress={() => void props.query.refetch()}
              />
            }
          />
        </View>
      </SafeAreaView>
    );
  }
  return <QueryScreen {...props} />;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.md, gap: spacing.section },
});
