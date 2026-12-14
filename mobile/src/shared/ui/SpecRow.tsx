import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "./theme";

type Spec = {
  label: string;
  value: string;
  tone?: "default" | "accent" | "success";
};
export type SpecRowProps = {
  items: [Spec, Spec, Spec];
  tone?: "info" | "accent" | "neutral";
};
export function SpecRow({ items, tone = "neutral" }: SpecRowProps) {
  return (
    <View
      style={[
        styles.row,
        {
          borderColor:
            tone === "info"
              ? colors.infoBorder
              : tone === "accent"
                ? colors.accentBorder
                : colors.cardBorder,
        },
      ]}
    >
      {items.map((item, index) => (
        <View key={index} style={[styles.column, index > 0 && styles.divider]}>
          <Text style={styles.label}>{item.label}</Text>
          <Text
            style={[
              styles.value,
              {
                color:
                  item.tone === "accent"
                    ? colors.primary
                    : item.tone === "success"
                      ? colors.successStrong
                      : colors.text,
              },
            ]}
          >
            {item.value}
          </Text>
        </View>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingVertical: 8,
  },
  column: {
    flex: 1,
    gap: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  divider: { borderLeftWidth: 1, borderLeftColor: colors.rule },
  label: {
    fontFamily: fonts.medium,
    fontSize: 9.5,
    lineHeight: 14,
    color: colors.textMuted,
    textAlign: "center",
  },
  value: {
    fontFamily: fonts.extraBold,
    fontSize: 11.5,
    lineHeight: 17,
    textAlign: "center",
  },
});
