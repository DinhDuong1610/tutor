import type { ComponentProps, ReactNode } from "react";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Icon } from "./Icon";
import { svgAccessibilityProps } from "./svgAccessibility";
import { colors, fonts, radius, shadows } from "./theme";

type Tab = {
  key: string;
  label: string;
  icon?: ComponentProps<typeof Icon>["name"];
};
export type FolderTabsProps = {
  tabs: [Tab, Tab];
  value: string;
  onChange: (key: string) => void;
  children: ReactNode;
};
export function FolderTabs({
  tabs,
  value,
  onChange,
  children,
}: FolderTabsProps) {
  const [focused, setFocused] = useState<string>();
  const right = value === tabs[1].key;
  return (
    <View style={styles.folder}>
      <View style={styles.ears}>
        <Svg
          width="100%"
          height={48}
          viewBox="0 0 328 48"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
          {...svgAccessibilityProps()}
        >
          <Path
            d={
              right
                ? "M0 16C0 8 7 2 15 2H154C162 2 166 6 168 12V48H0V16Z"
                : "M164 10C164 4 169 2 176 2H312C320 2 328 9 328 18V48H164V10Z"
            }
            fill={colors.surface}
          />
          <Path
            d={
              right
                ? "M162 14C168 4 174 0 184 0H312C321 0 328 7 328 16V48H0V36H134C148 36 156 26 162 14Z"
                : "M0 16C0 7 7 0 16 0H148C158 0 164 8 171 20C176 30 182 36 196 36H328V48H0V16Z"
            }
            fill={colors.card}
            stroke={colors.divider}
          />
          <Path d="M327 44H1V49H327V44Z" fill={colors.card} />
        </Svg>
        <View accessibilityRole="tablist" style={styles.tablist}>
          {tabs.map((tab) => {
            const selected = value === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected }}
                onPress={() => onChange(tab.key)}
                onFocus={() => setFocused(tab.key)}
                onBlur={() => setFocused(undefined)}
                style={({ pressed }) => [
                  styles.tab,
                  focused === tab.key && { borderColor: colors.primary },
                  pressed && { opacity: 0.7 },
                ]}
              >
                {tab.icon ? (
                  <Icon
                    name={tab.icon}
                    size={15}
                    color={selected ? colors.primary : colors.textMuted}
                  />
                ) : null}
                <Text
                  style={[
                    styles.label,
                    {
                      fontSize: selected ? 14 : 13,
                      color: selected ? colors.primary : colors.textMuted,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.sheet}>{children}</View>
    </View>
  );
}
const styles = StyleSheet.create({
  folder: {
    boxShadow: shadows.stackedPaper,
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
  },
  ears: { height: 48 },
  tablist: { flexDirection: "row", height: 48 },
  tab: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "transparent",
    borderRadius: radius.sm,
  },
  label: { fontFamily: fonts.semiBold, lineHeight: 20 },
  sheet: {
    padding: 16,
    gap: 12,
    backgroundColor: colors.card,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1.2,
    borderColor: colors.divider,
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
  },
});
