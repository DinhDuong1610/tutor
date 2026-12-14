// Tutor class list, FK-16 U2b: only the signed-in tutor's classes, no student selector.
import { StyleSheet, View } from "react-native";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { Button } from "@/shared/ui/Button";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { spacing } from "@/shared/ui/theme";
import { AssignedClasses } from "@/features/tutor-home/components/AssignedClasses";
import { useAllClasses } from "../api";

export function TutorClassListScreen({
  onOpenClass,
  onCalendar,
}: {
  onOpenClass: (id: string) => void;
  onCalendar: () => void;
}) {
  const query = useAllClasses(null);
  return (
    <QueryScreen
      title="Lớp học"
      query={query}
      padded={false}
      scroll
      header={
        <BrandHeader
          variant="editorial"
          title="Lớp học"
          titleSize={23}
          eyebrow="Gia sư Toán 8"
          action={
            <Button
              singleLine
              title="Lịch rảnh"
              size="sm"
              variant="secondary"
              onPress={onCalendar}
            />
          }
        />
      }
      empty={{
        when: (data) => data.items.length === 0,
        message:
          "Bạn chưa có lớp nào. Lớp sẽ hiện sau khi bạn chấp nhận đề nghị.",
      }}
    >
      {() => (
        <View style={styles.body}>
          <AssignedClasses compact query={query} onOpenClass={onOpenClass} />
        </View>
      )}
    </QueryScreen>
  );
}
const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.md, gap: spacing.section },
});
