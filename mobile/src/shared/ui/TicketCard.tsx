import type { ReactNode } from "react";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { svgAccessibilityProps } from "./svgAccessibility";
import { colors, minTouchSize, radius, shadows } from "./theme";

export type TicketCardProps = {
  tone: "info" | "accent";
  stub: ReactNode;
  body: ReactNode;
  emphasized?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};
export function TicketCard({
  tone,
  stub,
  body,
  emphasized = false,
  onPress,
  accessibilityLabel,
}: TicketCardProps) {
  const [focused, setFocused] = useState(false);
  const stubColor = tone === "info" ? colors.infoSurface : colors.accentSoft;
  const content = (
    <>
      <View style={[styles.stub, { backgroundColor: stubColor }]}>{stub}</View>
      <View style={styles.perforation}>
        <View style={[styles.stubHalf, { backgroundColor: stubColor }]} />
        <Svg width="100%" height={16} {...svgAccessibilityProps()}>
          <Line
            x1={16}
            y1={8}
            x2="95%"
            y2={8}
            stroke={colors.ruleStrong}
            strokeWidth={1.4}
            strokeDasharray="4 4"
          />
        </Svg>
        <View style={[styles.notch, { left: -8 }]} />
        <View style={[styles.notch, { right: -8 }]} />
      </View>
      <View style={styles.body}>{body}</View>
    </>
  );
  const style = [
    styles.frame,
    emphasized && { borderColor: colors.accentBorder, borderWidth: 1.2 },
    focused && { borderColor: colors.primary, borderWidth: 2 },
  ];
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [style, pressed && { opacity: 0.92 }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}
const styles = StyleSheet.create({
  frame: {
    width: "100%",
    minHeight: minTouchSize,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.card,
    overflow: "hidden",
    boxShadow: shadows.stackedPaper,
  },
  stub: { paddingVertical: 14, paddingHorizontal: 16, gap: 9 },
  perforation: { height: 16, backgroundColor: colors.card },
  stubHalf: { position: "absolute", left: 0, right: 0, top: 0, height: 8 },
  notch: {
    position: "absolute",
    top: 0,
    width: 16,
    height: 16,
    borderRadius: radius.full,
    backgroundColor: colors.background,
  },
  body: {
    backgroundColor: colors.card,
    paddingTop: 8,
    paddingHorizontal: 16,
    paddingBottom: 14,
    gap: 10,
  },
});
