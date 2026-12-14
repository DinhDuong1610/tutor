import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ProgressRing } from "./ProgressRing";
import type { ProgressRingProps } from "./ProgressRing";
import { colors, fonts, minTouchSize, radius, shadows } from "./theme";

type StatItem = {
  ring: ProgressRingProps;
  label: string;
  value: string;
  caption: string;
  valueTone?: "default" | "accent";
  captionTone?: "default" | "accent";
};
export type BentoStatProps = {
  items: [StatItem, StatItem];
  onPressItem?: (index: number) => void;
};
export function BentoStat({ items, onPressItem }: BentoStatProps) {
  const [focused, setFocused] = useState<number>();
  return (
    <View style={styles.strip}>
      {items.map((item, index) => {
        const content = (
          <>
            <ProgressRing {...item.ring} />
            <View style={styles.copy}>
              <Text style={styles.label}>{item.label}</Text>
              <Text
                style={[
                  styles.value,
                  item.valueTone === "accent" && { color: colors.primary },
                ]}
              >
                {item.value}
              </Text>
              <Text
                style={[
                  styles.caption,
                  item.captionTone === "accent" && {
                    fontFamily: fonts.bold,
                    color: colors.primary,
                  },
                ]}
              >
                {item.caption}
              </Text>
            </View>
          </>
        );
        const style = [
          styles.item,
          index > 0 && styles.divider,
          focused === index && {
            outlineColor: colors.primary,
            outlineWidth: 2,
            outlineStyle: "solid" as const,
          },
        ];
        return onPressItem ? (
          <Pressable
            key={index}
            accessibilityRole="button"
            accessibilityLabel={`${item.label}, ${item.value}, ${item.caption}, ${item.ring.accessibilityLabel}`}
            onPress={() => onPressItem(index)}
            onFocus={() => setFocused(index)}
            onBlur={() => setFocused(undefined)}
            style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
          >
            {content}
          </Pressable>
        ) : (
          <View key={index} style={style}>
            {content}
          </View>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  strip: {
    minHeight: 80,
    flexDirection: "row",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.card,
    paddingVertical: 13,
    paddingHorizontal: 14,
    boxShadow: shadows.paper,
  },
  item: {
    flex: 1,
    minHeight: minTouchSize,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingRight: 6,
  },
  divider: {
    borderLeftWidth: 1,
    borderLeftColor: colors.rule,
    paddingLeft: 12,
    paddingRight: 0,
  },
  copy: { flex: 1, gap: 2 },
  label: {
    fontFamily: fonts.semiBold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.textMuted,
  },
  value: {
    fontFamily: fonts.extraBold,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.text,
  },
  caption: {
    fontFamily: fonts.regular,
    fontSize: 10,
    lineHeight: 14,
    color: colors.textMuted,
  },
});
