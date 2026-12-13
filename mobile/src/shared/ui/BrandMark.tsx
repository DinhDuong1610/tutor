import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { svgAccessibilityProps } from "./svgAccessibility";
import { colors, spacing, typography } from "./theme";

/**
 * The TutorBridge mark and name, Figma `PC / Logo / Mark` (77:7, #278): an arched bridge drawn in
 * `accent`. The drawing is decoration; the name beside it is the text.
 */
export function BrandMark() {
  return (
    <View style={styles.row}>
      <Svg width={30} height={20} viewBox="0 0 36 24" fill="none" {...svgAccessibilityProps()}>
        <Path d="M3 19.5C3 10.875 9.75 4.5 18 4.5C26.25 4.5 33 10.875 33 19.5" strokeWidth={3.375} strokeLinecap="round" stroke={colors.accent} />
        <Path d="M1.5 19.5H34.5" strokeWidth={2.625} strokeLinecap="round" stroke={colors.accent} />
        <Path d="M9 18.75V11.625M13.5 18.75V7.875M18 18.75V6.375M22.5 18.75V7.875M27 18.75V11.625" strokeWidth={1.95} strokeLinecap="round" stroke={colors.accent} />
      </Svg>
      <Text style={styles.name}>TutorBridge</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  name: { ...typography.heading, color: colors.text },
});
