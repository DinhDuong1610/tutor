import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "./theme";

export type MiniPaperCalProps = {
  weekday: string;
  day: string;
  size: "md" | "sm";
  tone?: "accent" | "info";
};
export function MiniPaperCal({
  weekday,
  day,
  size,
  tone = "accent",
}: MiniPaperCalProps) {
  const small = size === "sm";
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${weekday}, ngày ${day}`}
      style={[
        styles.frame,
        {
          width: small ? 38 : 46,
          minHeight: small ? 40 : 50,
          borderRadius: small ? radius.sm : radius.field,
        },
      ]}
    >
      <Text
        style={[
          styles.weekday,
          {
            backgroundColor:
              tone === "accent" ? colors.primary : colors.secondaryText,
            fontSize: small ? 7.5 : 9,
            lineHeight: small ? 11 : 13,
            paddingVertical: small ? 1.5 : 2,
          },
        ]}
      >
        {weekday}
      </Text>
      <Text
        style={[
          styles.day,
          { fontSize: small ? 14 : 20, lineHeight: small ? 20 : 28 },
        ]}
      >
        {day}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  frame: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    alignSelf: "center",
    flexGrow: 0,
    flexShrink: 0,
  },
  weekday: {
    alignSelf: "stretch",
    textAlign: "center",
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },
  day: {
    fontFamily: fonts.extraBold,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
});
