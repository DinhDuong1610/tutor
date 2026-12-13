import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { minTouchSize } from "@/shared/ui/theme";

type JsonChild = JsonNode | string;
type JsonNode = {
  type: string;
  props?: Record<string, unknown>;
  children?: JsonChild[] | null;
};

const INTERACTIVE_ROLES = new Set(["button", "link", "checkbox", "radio", "tab", "switch"]);

function toNodeArray(tree: ReturnType<typeof screen.toJSON>): JsonNode[] {
  if (!tree) return [];
  return (Array.isArray(tree) ? tree : [tree]) as unknown as JsonNode[];
}

function stringProp(node: JsonNode, key: string): string {
  const value = node.props?.[key];
  return typeof value === "string" ? value.trim() : "";
}

function isHidden(node: JsonNode): boolean {
  return node.props?.accessibilityElementsHidden === true || node.props?.importantForAccessibility === "no-hide-descendants";
}

function collectText(node: JsonNode): string {
  if (isHidden(node) || !node.children) return "";
  return node.children
    .map((child) => (typeof child === "string" ? child : collectText(child)))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function visit(nodes: JsonNode[], fn: (node: JsonNode) => void): void {
  for (const node of nodes) {
    if (isHidden(node)) continue;
    fn(node);
    if (node.children) {
      const childNodes = node.children.filter((c): c is JsonNode => typeof c !== "string");
      visit(childNodes, fn);
    }
  }
}

function hitSlopSpan(node: JsonNode, keys: ["top", "bottom"] | ["left", "right"]): number {
  const raw = node.props?.hitSlop;
  if (typeof raw === "number") return raw * 2;
  if (raw && typeof raw === "object") {
    const slop = raw as Record<string, unknown>;
    const first = slop[keys[0]];
    const second = slop[keys[1]];
    return (typeof first === "number" ? first : 0) + (typeof second === "number" ? second : 0);
  }
  return 0;
}

function meetsVerticalTouchTarget(node: JsonNode): boolean {
  const flat = StyleSheet.flatten(node.props?.style as never) as Record<string, unknown> | undefined;
  const minH = typeof flat?.minHeight === "number" ? flat.minHeight : 0;
  const height = typeof flat?.height === "number" ? flat.height : 0;
  return Math.max(minH, height) + hitSlopSpan(node, ["top", "bottom"]) >= minTouchSize;
}

export type MobileA11yOptions = {
  requireHeader?: boolean;
  checkTouchTargets?: boolean;
  requireIndicatorLabel?: boolean;
  allowTextLinkWithoutMinHeight?: boolean;
};

/**
 * Verifies mobile AT14 requirements on the currently rendered React Native tree:
 * - at least one accessible header (`accessibilityRole="header"`),
 * - every interactive button/link/checkbox/radio/tab/switch has a non-empty accessible name and >=48pt touch target,
 * - every `TextInput` and `ActivityIndicator` has a non-empty `accessibilityLabel`.
 */
export function assertMobileA11y(options: MobileA11yOptions = {}): void {
  const { requireHeader = true, checkTouchTargets = true, requireIndicatorLabel = true, allowTextLinkWithoutMinHeight = false } = options;
  const roots = toNodeArray(screen.toJSON());
  expect(roots.length).toBeGreaterThan(0);

  let headerCount = 0;

  visit(roots, (node) => {
    const role = stringProp(node, "accessibilityRole");
    const explicitLabel = stringProp(node, "accessibilityLabel") || stringProp(node, "aria-label");

    if (role === "header") {
      headerCount += 1;
      expect(explicitLabel || collectText(node)).not.toBe("");
    }

    if (INTERACTIVE_ROLES.has(role)) {
      const name = explicitLabel || collectText(node);
      expect(name).not.toBe("");

      const isBackdrop = explicitLabel === "Đóng";
      if (checkTouchTargets && !isBackdrop && !(allowTextLinkWithoutMinHeight && role === "link" && node.type === "Text")) {
        expect({ role, name, minTouchMet: meetsVerticalTouchTarget(node) }).toEqual({
          role,
          name,
          minTouchMet: true,
        });
      }
    }

    if (node.type === "TextInput" || node.type === "RCTTextInput") {
      expect({ type: node.type, hasLabel: explicitLabel.length > 0 }).toEqual({
        type: node.type,
        hasLabel: true,
      });
    }

    if (requireIndicatorLabel && (node.type === "ActivityIndicator" || role === "progressbar")) {
      expect({ type: node.type, hasLabel: explicitLabel.length > 0 }).toEqual({
        type: node.type,
        hasLabel: true,
      });
    }
  });

  if (requireHeader) {
    expect(headerCount).toBeGreaterThanOrEqual(1);
  }
}
