import { Stack } from "expo-router";
import { View } from "react-native";
import { PendingMaterialProvider } from "@/features/materials/uploadStore";
import { RoleTabBar } from "@/features/navigation/RoleTabBar";
import { RequireRole } from "@/shared/session/RequireRole";
import { colors } from "@/shared/ui/theme";

// Tutor area (GS screens), only for a TUTOR session. The tab bar sits under the stack, on the root screen of each
// tab (#205).
export default function TutorLayout() {
  return (
    <RequireRole role="TUTOR">
      <PendingMaterialProvider>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <Stack screenOptions={{ headerShown: false }} />
          <RoleTabBar role="TUTOR" />
        </View>
      </PendingMaterialProvider>
    </RequireRole>
  );
}
