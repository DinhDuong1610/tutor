import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "./Icon";
import { colors, fonts, minTouchSize, radius, shadows, typography } from "./theme";

export type NavigationTab = {
  key: string;
  label: string;
  icon: IconName;
  /** Optional filled/selected icon variant; falls back to mapped `_fill` icon or `icon`. */
  activeIcon?: IconName;
  /** Unread count for the badge (PH01: "Số chưa đọc trên 99 hiện 99+"). No badge when 0 or absent. */
  unread?: number;
};

export type NavigationRole = "parent" | "tutor";
export type NavigationKey = "home" | "search" | "offers" | "classes" | "inbox" | "account";

type LegacyProps = {
  tabs: NavigationTab[];
  selectedKey: string;
  onSelect: (key: string) => void;
  /** Key of the raised center circular button (default `"classes"`). */
  centerKey?: string;
};

type RoleProps = {
  role: NavigationRole;
  active: NavigationKey;
  onNavigate: (key: NavigationKey) => void;
  unread?: { inbox?: number };
};

type Props = LegacyProps | RoleProps;

// OP-22 (Đính, 12/11/2026): the tab labels stop growing at 1.3x, so five labels fit a 360 dp screen at
// 200% text. The accessible name still reads the full unread count ("N thông báo chưa đọc").
const TAB_TEXT_MAX_SCALE = 1.3;
const DOCK_MAX_WIDTH = 336;
const DOCK_HEIGHT = 60;
const CENTER_HALO_SIZE = 54;
const CENTER_BUTTON_SIZE = 44;
const TAB_ICON_SIZE = 21;

const badgeText = (unread: number) => (unread > 99 ? "99+" : String(unread));

const ACTIVE_ICON_FALLBACK: Partial<Record<IconName, IconName>> = {
  home: "home_fill",
  notifications: "notifications_fill",
  person: "person_fill",
};

const IDLE_ICON_FALLBACK: Partial<Record<IconName, IconName>> = {
  home_fill: "home",
  notifications_fill: "notifications",
  person_fill: "person",
};

function resolveIcon(tab: NavigationTab, selected: boolean): IconName {
  if (selected) return tab.activeIcon ?? ACTIVE_ICON_FALLBACK[tab.icon] ?? tab.icon;
  return IDLE_ICON_FALLBACK[tab.icon] ?? tab.icon;
}

function defaultTabsForRole(role: NavigationRole, inboxUnread: number): NavigationTab[] {
  if (role === "parent") {
    return [
      { key: "home", label: "Tổng quan", icon: "home", activeIcon: "home_fill" },
      { key: "search", label: "Tìm gia sư", icon: "search" },
      { key: "classes", label: "Lớp học", icon: "event" },
      { key: "inbox", label: "Thông báo", icon: "notifications", activeIcon: "notifications_fill", unread: inboxUnread },
      { key: "account", label: "Tài khoản", icon: "person", activeIcon: "person_fill" },
    ];
  }
  return [
    { key: "home", label: "Tổng quan", icon: "home", activeIcon: "home_fill" },
    { key: "offers", label: "Đề nghị", icon: "mark_email_unread" },
    { key: "classes", label: "Lớp học", icon: "event" },
    { key: "inbox", label: "Thông báo", icon: "notifications", activeIcon: "notifications_fill", unread: inboxUnread },
    { key: "account", label: "Tài khoản", icon: "person", activeIcon: "person_fill" },
  ];
}

function isRoleProps(props: Props): props is RoleProps {
  return "role" in props;
}

/**
 * Bottom tab bar, v2 `SIG / FloatingPaperDock` (Figma `87:222`, FK-16): floating white paper dock
 * (max 336 wide), 5 tabs with a raised circular "Lớp học" button in the center, and an `accentSoft`
 * pill behind the selected side tab. Unread notifications show an `accent` dot while keeping the
 * full count in `accessibilityLabel`.
 */
export function NavigationBar(props: Props) {
  const insets = useSafeAreaInsets();
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const tabs = isRoleProps(props) ? defaultTabsForRole(props.role, props.unread?.inbox ?? 0) : props.tabs;
  const selectedKey = isRoleProps(props) ? props.active : props.selectedKey;
  const centerKey = isRoleProps(props) ? "classes" : (props.centerKey ?? "classes");
  const onSelect = isRoleProps(props)
    ? (key: string) => props.onNavigate(key as NavigationKey)
    : props.onSelect;

  return (
    <View style={[styles.dockWrap, { paddingBottom: DOCK_BOTTOM_PAD + insets.bottom }]}>
      <View accessibilityRole="tablist" style={styles.dock}>
        {tabs.map((tab) => {
          const selected = tab.key === selectedKey;
          const focused = focusedKey === tab.key;
          const unread = tab.unread ?? 0;
          const isCenter = tab.key === centerKey && tabs.length >= 5;
          const a11yLabel = unread > 0 ? `${tab.label}, ${badgeText(unread)} thông báo chưa đọc` : tab.label;

          if (isCenter) {
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={a11yLabel}
                hitSlop={{ top: 24 }}
                onPress={() => onSelect(tab.key)}
                onFocus={() => setFocusedKey(tab.key)}
                onBlur={() => setFocusedKey((current) => (current === tab.key ? null : current))}
                style={styles.centerTab}
              >
                {({ pressed }) => (
                  <>
                    <View
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      style={styles.centerHalo}
                    />
                    <View
                      testID={`nav-center-${tab.key}`}
                      style={[
                        styles.centerCircle,
                        selected ? styles.centerCircleSelected : styles.centerCircleIdle,
                        pressed && styles.centerCirclePressed,
                        pressed && selected && styles.centerCircleSelectedPressed,
                        focused && styles.centerCircleFocused,
                      ]}
                    >
                      <Icon
                        name={resolveIcon(tab, selected)}
                        size={TAB_ICON_SIZE}
                        color={selected ? colors.onPrimary : colors.secondaryText}
                      />
                    </View>
                    <Text
                      maxFontSizeMultiplier={TAB_TEXT_MAX_SCALE}
                      numberOfLines={1}
                      style={[
                        styles.label,
                        styles.centerLabel,
                        selected ? styles.labelSelected : styles.centerLabelIdle,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </>
                )}
              </Pressable>
            );
          }

          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={a11yLabel}
              onPress={() => onSelect(tab.key)}
              onFocus={() => setFocusedKey(tab.key)}
              onBlur={() => setFocusedKey((current) => (current === tab.key ? null : current))}
              style={({ pressed }) => [
                styles.sideTab,
                selected && styles.sideTabSelected,
                pressed && !selected && styles.sideTabPressed,
                pressed && selected && styles.sideTabSelectedPressed,
                focused && styles.sideTabFocused,
              ]}
            >
              <View style={styles.iconBox}>
                <Icon
                  name={resolveIcon(tab, selected)}
                  size={TAB_ICON_SIZE}
                  color={selected ? colors.primary : colors.textMuted}
                />
                {unread > 0 ? (
                  <View
                    testID={`tab-unread-${tab.key}`}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={styles.unreadDot}
                  />
                ) : null}
              </View>
              <Text
                maxFontSizeMultiplier={TAB_TEXT_MAX_SCALE}
                numberOfLines={1}
                style={[styles.label, selected ? styles.labelSelected : null]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const DOCK_BOTTOM_PAD = 10;

const styles = StyleSheet.create({
  dockWrap: {
    alignItems: "center",
    paddingTop: 18,
    paddingHorizontal: 12,
    backgroundColor: "transparent",
  },
  dock: {
    width: "100%",
    maxWidth: DOCK_MAX_WIDTH,
    minHeight: DOCK_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: radius.dock,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
    boxShadow: shadows.float,
    overflow: "visible",
  },
  sideTab: {
    flex: 1,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRadius: 14,
  },
  sideTabSelected: {
    backgroundColor: colors.accentSoft,
  },
  sideTabPressed: {
    backgroundColor: colors.accentSoft,
    opacity: 0.7,
  },
  sideTabSelectedPressed: {
    opacity: 0.75,
  },
  sideTabFocused: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  iconBox: {
    position: "relative",
    width: 28,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadDot: {
    position: "absolute",
    top: 0,
    right: 1,
    width: 7,
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  label: {
    ...typography.dockLabel,
    color: colors.textMuted,
    textAlign: "center",
  },
  labelSelected: {
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  centerTab: {
    flex: 1,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 4,
    overflow: "visible",
  },
  centerHalo: {
    position: "absolute",
    top: -29,
    width: CENTER_HALO_SIZE,
    height: CENTER_HALO_SIZE,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  centerCircle: {
    position: "absolute",
    top: -24,
    width: CENTER_BUTTON_SIZE,
    height: CENTER_BUTTON_SIZE,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  centerCircleIdle: {
    backgroundColor: colors.secondarySurface,
    boxShadow: shadows.tactileSecondary,
  },
  centerCircleSelected: {
    backgroundColor: colors.primary,
    boxShadow: shadows.tactilePrimary,
  },
  centerCirclePressed: {
    transform: [{ translateY: 2 }],
    boxShadow: "none",
    backgroundColor: colors.infoBorder,
  },
  centerCircleSelectedPressed: {
    backgroundColor: colors.primaryPressed,
  },
  centerCircleFocused: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  centerLabel: {
    marginTop: 22,
  },
  centerLabelIdle: {
    fontFamily: fonts.semiBold,
    color: colors.secondaryText,
  },
});
