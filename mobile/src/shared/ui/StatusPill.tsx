import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "./theme";

export type StatusPillProps = { label: string; variant?: "card" | "soft" };
export function StatusPill({ label, variant = "card" }: StatusPillProps) {
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[
        styles.pill,
        {
          backgroundColor:
            variant === "card" ? colors.card : colors.successSurface,
        },
      ]}
    >
      <View style={styles.dot} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.successBorder,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.success,
  },
  label: {
    fontFamily: fonts.semiBold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.success,
  },
});
