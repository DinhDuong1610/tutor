import { Pressable, View } from "react-native";
import { Icon } from "@/shared/ui/Icon";
import { spacing } from "@/shared/ui/theme";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { IllustratedHeader } from "@/shared/ui/IllustratedHeader";
import { StudentPill } from "@/shared/ui/StudentSwitcher";

/** Class-bound screens never change the global student selection. */
export function ClassHeader({
  illustration,
  subtitle,
  onBack,
  studentName,
}: {
  illustration: "paperClock" | "mathStack";
  subtitle?: string;
  onBack?: () => void;
  studentName?: string;
}) {
  return (
    <View
      style={{
        marginHorizontal: -spacing.md,
        marginTop: -spacing.md,
        marginBottom: -10,
      }}
    >
      <BrandHeader
        variant="bar"
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {studentName ? <StudentPill name={studentName} grade={8} /> : null}
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
              onPress={onBack}
              style={{
                minHeight: 48,
                minWidth: 48,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="chevron_left" size={18} />
            </Pressable>
          ) : null}
          </View>
        }
      />
      <IllustratedHeader
        title="Lớp học"
        subtitle={subtitle ?? "Toán 8 · đại số"}
        illustration={illustration}
      />
    </View>
  );
}
