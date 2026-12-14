import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { svgAccessibilityProps } from "./svgAccessibility";
import { colors, fonts } from "./theme";

export type ProgressRingProps = {
  size: 40 | 42 | 44 | 76;
  progress: number;
  label: string;
  tone: "success" | "accent";
  accessibilityLabel: string;
};
export function ProgressRing({
  size,
  progress,
  label,
  tone,
  accessibilityLabel,
}: ProgressRingProps) {
  const stroke = size === 76 ? 7 : 4;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = Number.isFinite(progress)
    ? Math.max(0, Math.min(1, progress))
    : 0;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg
        width={size}
        height={size}
        style={StyleSheet.absoluteFill}
        {...svgAccessibilityProps()}
      >
        <Circle
          testID="progress-track"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={colors.rule}
          strokeWidth={stroke}
        />
        {fraction > 0 ? (
          <Circle
            testID="progress-arc"
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={tone === "accent" ? colors.accent : colors.successAccent}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - fraction)}
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        ) : null}
      </Svg>
      <Text
        style={{
          fontFamily: fonts.extraBold,
          fontSize: size === 76 ? 20 : 11,
          lineHeight: size === 76 ? 26 : 16,
          color:
            size === 76
              ? colors.text
              : tone === "accent"
                ? colors.primary
                : colors.successStrong,
          letterSpacing: size === 76 ? -0.2 : 0,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
