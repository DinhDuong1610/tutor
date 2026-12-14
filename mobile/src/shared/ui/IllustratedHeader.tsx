import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { svgAccessibilityProps } from "./svgAccessibility";
import { colors, fonts } from "./theme";

export type IllustratedHeaderProps = {
  title: string;
  subtitle?: string;
  illustration: "paperClock" | "mathStack";
};
/** Figma path geometry; decorative shades from the exact Figma illus palette (FK-16). */
export function IllustratedHeader({
  title,
  subtitle,
  illustration,
}: IllustratedHeaderProps) {
  return (
    <View style={styles.frame}>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <Svg
        testID={`illustration-${illustration}`}
        width={206}
        height={112}
        viewBox={illustration === "paperClock" ? "0 0 220 120" : "0 0 206 112"}
        style={styles.illustration}
        {...svgAccessibilityProps()}
      >
        {illustration === "paperClock" ? (
          <>
            <Path
              d="M20.1667 99.6923L60.5 79.3846L199.833 88.6154L166.833 112.615L20.1667 99.6923Z"
              fill={colors.illusBlueBase}
            />
            <Path
              d="M20.1667 99.6923L166.833 112.615L165 116.308L18.3333 103.385L20.1667 99.6923Z"
              fill={colors.illusBlueEdge}
            />
            <Path
              d="M67.8333 88.6154C45.8333 79.3846 34.8333 60.9231 38.5 42.4615C56.8333 48 69.6667 64.6154 73.3333 86.7692L67.8333 88.6154Z"
              fill={colors.illusLeaf}
            />
            <Path
              d="M78.8333 84.9231C66 66.4615 66 48 77 33.2308C88 46.1538 91.6667 66.4615 86.1667 84.9231H78.8333Z"
              fill={colors.illusLeafLight}
            />
            <Path
              d="M154 88.6154C176 77.5385 188.833 55.3846 185.167 33.2308C166.833 42.4615 154 62.7692 150.333 86.7692L154 88.6154Z"
              fill={colors.illusLeaf}
            />
            <Path
              d="M144.833 86.7692C159.5 68.3077 161.333 48 150.333 31.3846C139.333 46.1538 135.667 66.4615 139.333 86.7692H144.833Z"
              fill={colors.illusLeafLight}
            />
            <Path
              d="M143 24L168.667 86.7692L141.167 97.8462L133.833 29.5385L143 24Z"
              fill={colors.illusClockEdge}
            />
            <Path
              d="M89.8333 20.3077L146.667 24L141.167 99.6923L69.6667 90.4615L89.8333 20.3077Z"
              fill={colors.illusClock}
            />
            <Path
              d="M89.8333 20.3077L146.667 24L144.833 28.6154L88.9167 24.9231L89.8333 20.3077Z"
              fill={colors.illusClockLight}
            />
            <Path
              d="M111.833 87.6923C127.527 87.6923 140.25 74.8808 140.25 59.0769C140.25 43.2731 127.527 30.4615 111.833 30.4615C96.1392 30.4615 83.4167 43.2731 83.4167 59.0769C83.4167 74.8808 96.1392 87.6923 111.833 87.6923Z"
              fill={colors.illusClockFace}
            />
            <Path
              d="M137.5 59.0769C137.5 73.3514 126.009 84.9231 111.833 84.9231C97.658 84.9231 86.1667 73.3514 86.1667 59.0769C86.1667 44.8025 97.658 33.2308 111.833 33.2308C126.009 33.2308 137.5 44.8025 137.5 59.0769Z"
              strokeWidth="1.5"
              stroke={colors.illusClockRule}
            />
            <Path
              d="M111.833 36V39.6923M111.833 78.4615V82.1538M88.9167 59.0769H92.5833M131.083 59.0769H134.75M96.25 43.3846L99 46.1538M124.667 72L127.417 74.7692M127.417 43.3846L124.667 46.1538M99 72L96.25 74.7692"
              strokeWidth="2"
              strokeLinecap="round"
              stroke={colors.illusTick}
            />
            <Path
              d="M111.833 59.0769L102.667 49.8462"
              strokeWidth="3"
              strokeLinecap="round"
              stroke={colors.illusHand}
            />
            <Path
              d="M111.833 59.0769L123.75 51.6923"
              strokeWidth="2.5"
              strokeLinecap="round"
              stroke={colors.illusInk}
            />
            <Path
              d="M111.833 62.0308C113.453 62.0308 114.767 60.7083 114.767 59.0769C114.767 57.4456 113.453 56.1231 111.833 56.1231C110.213 56.1231 108.9 57.4456 108.9 59.0769C108.9 60.7083 110.213 62.0308 111.833 62.0308Z"
              fill={colors.accent}
            />
          </>
        ) : (
          <>
            <Path
              d="M115.5 112.615C152.963 112.615 183.333 108.483 183.333 103.385C183.333 98.2866 152.963 94.1538 115.5 94.1538C78.0366 94.1538 47.6666 98.2866 47.6666 103.385C47.6666 108.483 78.0366 112.615 115.5 112.615Z"
              fill={colors.illusShadow}
              fillOpacity="0.55"
            />
            <Path
              d="M67.8333 95.9999C40.3333 88.6153 29.3333 66.4615 33 44.3076C53.1667 51.6922 69.6667 70.1538 73.3333 92.3076L67.8333 95.9999Z"
              fill={colors.illusLeaf}
            />
            <Path
              d="M77 90.4614C60.5 71.9999 58.6666 47.9999 69.6666 31.3845C84.3333 44.3076 88 68.3076 82.5 90.4614H77Z"
              fill={colors.illusLeafLight}
            />
            <Path
              d="M104.5 24L177.833 36.9231L159.5 105.231L88 92.3077L104.5 24Z"
              fill={colors.illusBookBlue}
            />
            <Path
              d="M89.8333 16.6155L163.167 22.1539L154 97.8462L80.6666 92.3078L89.8333 16.6155Z"
              fill={colors.illusBookOrange}
            />
            <Path
              d="M77 18.4614L143 23.9999L133.833 99.6922L66 92.3076L77 18.4614Z"
              fill={colors.illusPage}
              stroke={colors.illusPageEdge}
            />
            <Path
              d="M89.8334 40.6153L94.4167 47.9999L101.75 33.2307H121"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              stroke={colors.illusInk}
            />
            <Path
              d="M105.417 40.6155L111.833 48.0001M111.833 40.6155L105.417 48.0001"
              strokeWidth="2.4"
              strokeLinecap="round"
              stroke={colors.illusInk}
            />
            <Path
              d="M115.5 36.923C116.417 35.5384 119.167 35.5384 119.167 37.3845C119.167 38.7692 115.5 40.6153 115.5 41.5384H120.083"
              strokeWidth="1.8"
              strokeLinecap="round"
              stroke={colors.illusInk}
            />
            <Path
              d="M84.3334 59.0769L126.5 62.7692"
              strokeWidth="3.2"
              strokeLinecap="round"
              stroke={colors.illusRuleBlue}
            />
            <Path
              d="M82.5 70.1538L122.833 73.8461"
              strokeWidth="3.2"
              strokeLinecap="round"
              stroke={colors.illusRuleBlue}
            />
            <Path
              d="M80.6666 81.2307L113.667 83.9999"
              strokeWidth="3.2"
              strokeLinecap="round"
              stroke={colors.illusRuleLight}
            />
          </>
        )}
      </Svg>
      <Svg
        width="100%"
        height={26}
        viewBox="0 0 360 26"
        preserveAspectRatio="none"
        style={styles.wave}
        {...svgAccessibilityProps()}
      >
        <Path d="M0 15C95 2 245 26 360 9V26H0V15Z" fill={colors.background} />
      </Svg>
    </View>
  );
}
const styles = StyleSheet.create({
  frame: {
    minHeight: 140,
    backgroundColor: colors.brandBar,
    overflow: "hidden",
  },
  copy: {
    paddingLeft: 16,
    paddingTop: 12,
    paddingBottom: 44,
    width: 148,
    zIndex: 1,
  },
  title: {
    fontFamily: fonts.extraBold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.4,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
    width: 136,
  },
  illustration: { position: "absolute", right: 6, top: 10 },
  wave: { position: "absolute", bottom: 0, left: 0 },
});
