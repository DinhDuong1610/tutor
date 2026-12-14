import { StyleSheet, Text, View } from "react-native";
import { Icon } from "@/shared/ui/Icon";
import { colors, radius, typography } from "@/shared/ui/theme";

/** Own-profile APIs expose no display name; do not substitute a name from Figma. */
export function TutorHeaderChip() {
  return <View style={styles.chip}>
    <Icon name="person" size={22} />
    <View><Text style={styles.title}>Hồ sơ gia sư</Text><Text style={styles.caption}>Gia sư Toán 8</Text></View>
  </View>;
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4, paddingHorizontal: 8, borderRadius: radius.full, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.card },
  title: { ...typography.micro, color: colors.text },
  caption: { ...typography.dockLabel, color: colors.textMuted },
});
