import { Stack } from "expo-router";
import { View } from "react-native";
import { RoleTabBar } from "@/features/navigation/RoleTabBar";
import { SelectedStudentProvider } from "@/features/students/selection";
import { RequireRole } from "@/shared/session/RequireRole";
import { colors } from "@/shared/ui/theme";

// Parent area (PH screens), only for a PARENT session. The chosen child is shared by every PH screen, so it
// stays the same across tabs (#205). The tab bar sits under the stack, on the root screen of each tab.
export default function ParentLayout() {
  return (
    <RequireRole role="PARENT">
      <SelectedStudentProvider>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <Stack screenOptions={{ headerShown: false }} />
          <RoleTabBar role="PARENT" />
        </View>
      </SelectedStudentProvider>
    </RequireRole>
  );
}
