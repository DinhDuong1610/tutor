import { Platform } from "react-native";
import type { SvgProps } from "react-native-svg";

/**
 * Accessibility props for `react-native-svg`'s `<Svg>`.
 *
 * `react-native-svg` on web passes props straight to `react-native-web`'s
 * `unstable_createElement("svg", ...)` without `View`'s prop filter, so native-only props
 * (`accessible`, `accessibilityElementsHidden`, `importantForAccessibility`) leak onto the
 * `<svg>` DOM element and trigger React warnings. Keep native props on Android/iOS and map to
 * web-supported props when `Platform.OS === "web"`.
 */
export function svgAccessibilityProps(label?: string): Partial<SvgProps> {
  if (Platform.OS === "web") {
    return label !== undefined
      ? { accessibilityRole: "image", accessibilityLabel: label }
      : { "aria-hidden": true };
  }
  return {
    accessible: label !== undefined,
    accessibilityRole: label !== undefined ? "image" : undefined,
    accessibilityLabel: label,
    importantForAccessibility: label !== undefined ? "yes" : "no-hide-descendants",
    accessibilityElementsHidden: label === undefined,
  };
}
