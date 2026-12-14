import { View } from "react-native";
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
        onBack={onBack}
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {studentName ? <StudentPill name={studentName} grade={8} /> : null}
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
