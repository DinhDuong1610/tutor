/**
 * Design tokens (ADR-0009) of the mobile v2 "paper-craft" design (#278, Figma 87:2), the same roles
 * and values as the "Mobile v2" section of `docs/design/ui/02-nen-thiet-ke.md`. Screens use these
 * instead of raw values. State is never shown by color alone; every state also has text.
 *
 * Contrast, measured 30/11/2026 (WCAG 2.1; AA asks 4.5:1 for text, 3:1 for input edges and icons):
 * text 12.96 and textMuted 5.84 on background; primary 4.91 on background, 4.57 on surface, 4.80 on
 * infoSurface; onPrimary 5.37 on primary and 7.29 on primaryPressed; border 3.78 on background.
 * Figma's own brand orange (`accent`, 3.01) and paper edges (`divider`, 1.25) never carry text or
 * meaning on their own. Recheck when a color changes and update the table in `02-nen-thiet-ke.md`.
 */
export const colors = {
  background: "#FAF4EA",
  surface: "#F3ECE1",
  card: "#FFFFFF",
  text: "#1D2B44",
  textMuted: "#526075",
  border: "#8B7A66",
  divider: "#E7DBCC",
  primary: "#B04D0A",
  primaryPressed: "#8F3F08",
  onPrimary: "#FFFFFF",
  accent: "#DF6E1D",
  accentSurface: "#FDECD8",
  secondarySurface: "#DCE8F4",
  danger: "#B42318",
  dangerSurface: "#FDECEA",
  warning: "#8A5A00",
  warningSurface: "#FFF4DB",
  success: "#266838",
  successSurface: "#E2F2E6",
  info: "#1D4E89",
  infoSurface: "#ECF3FB",
  // v2 tokens from docs/design/ui/v2/components.md (FK-16). Text-bearing pairs are checked in theme.test.ts.
  accentSoft: "#FCECE0",
  accentBorder: "#F2C6A2",
  secondaryText: "#214B7A",
  successStrong: "#2B7A4B",
  successSoft: "#E8F5EC",
  successBorder: "#9AD0AC",
  successAccent: "#3D9A5F",
  dangerBorder: "#E6B5A8",
  cardBorder: "#E5D8C5",
  rule: "#EAE0D2",
  ruleStrong: "#DFD3C2",
  field: "#FBF7F0",
  paperNote: "#FFFBF2",
  paperNoteBorder: "#E6D9C3",
  brandBar: "#F3E8D6",
  warnSoft: "#FFF9F2",
  infoSoft: "#E3EEF9",
  infoBorder: "#C4D8EE",
  /** 3.0:1 on card: only for repeated or large text, never the only carrier of meaning. */
  textFaint: "#8C95A6",
  // Decorative SVG only: exact Figma shades, never semantic text or controls.
  illusBlueBase: "#BFD5E8",
  illusBlueEdge: "#9BB8D2",
  illusLeaf: "#7CA854",
  illusLeafLight: "#92BC68",
  illusClockEdge: "#C45C14",
  illusClock: "#EA812C",
  illusClockLight: "#F5A158",
  illusClockFace: "#FBF5EB",
  illusClockRule: "#E7D8C4",
  illusTick: "#536885",
  illusHand: "#2D4C73",
  illusInk: "#4B80B3",
  illusShadow: "#DFD2C0",
  illusBookBlue: "#86B1D6",
  illusBookOrange: "#E87D29",
  illusPage: "#FCF6EC",
  illusPageEdge: "#E5D7C5",
  illusRuleBlue: "#7FAAD0",
  illusRuleLight: "#A7C4DE",
} as const;

/** `section` 13 is the v2 gap between blocks of a screen; odd Figma values (5, 7, 9, 11) are used as is. */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48, section: 13 } as const;

/** `md` buttons and tiles, `lg` paper cards (Figma 13 and 18–20, rounded to the scale). */
export const radius = { xs: 6, sm: 8, field: 11, md: 12, button: 13, lg: 18, card: 20, sheet: 22, dock: 24, hero: 26, full: 999 } as const;

/**
 * Paper depth of v2, as React Native `boxShadow` (New Architecture). The hard offset without blur is
 * the paper edge; the soft one lifts it. Only cards, the floating dock and tactile buttons use them.
 */
export const shadows = {
  paper: "0px 3px 10px 0px rgba(107, 69, 36, 0.06), 0px 1px 2px 0px rgba(107, 69, 36, 0.03)",
  stackedPaper: "0px 3px 0px 0px #DBCCB8, 0px 8px 18px 0px rgba(97, 61, 31, 0.08)",
  float: "0px 8px 22px 0px rgba(89, 56, 26, 0.12)",
  sticky: "0px -4px 14px 0px rgba(31, 41, 69, 0.06)",
  tactilePrimary: "0px 3px 0px 0px #8F3F08, 0px 6px 12px 0px rgba(107, 61, 26, 0.14)",
  tactileSecondary: "0px 2.5px 0px 0px #B0C9E0, 0px 4px 8px 0px rgba(61, 97, 133, 0.08)",
} as const;

/**
 * Be Vietnam Pro, loaded in `src/app/_layout.tsx`. Each weight is its own family, so styles set
 * `fontFamily` and not `fontWeight` (Android would otherwise fall back to the system font). v2 draws
 * titles in Nunito; the app keeps the one approved family and its 700/800 weights (#278).
 */
export const fonts = {
  regular: "BeVietnamPro_400Regular",
  medium: "BeVietnamPro_500Medium",
  semiBold: "BeVietnamPro_600SemiBold",
  bold: "BeVietnamPro_700Bold",
  extraBold: "BeVietnamPro_800ExtraBold",
} as const;

/**
 * Sizes and line heights in points, as in the "Mobile v2" type table of `02-nen-thiet-ke.md`. Every
 * style has a line height so stacked Vietnamese marks (ệ, ẫ, ặ) are not clipped, at least 1.4 times
 * the size; where Figma is tighter (heading 18/25, label 13/18, micro 11/15) the line is one point
 * taller. `title` 28/36 (1.29) is the one exception of the table; `dateNumeral` holds digits only.
 * Text scales with the system font size; never fix a height around text.
 */
export const typography = {
  title: { fontFamily: fonts.extraBold, fontSize: 28, lineHeight: 36 },
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  bodyStrong: { fontFamily: fonts.semiBold, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.semiBold, fontSize: 13, lineHeight: 19 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  /** Small counts and chips, Figma `PC / Micro`. */
  badge: { fontFamily: fonts.semiBold, fontSize: 11, lineHeight: 16 },
  dateNumeral: { fontFamily: fonts.extraBold, fontSize: 20, lineHeight: 26, fontVariant: ["tabular-nums"] },
  // v2 sizes from docs/design/ui/v2/components.md (FK-16): Figma draws smaller than the v1 scale.
  screenTitle: { fontFamily: fonts.extraBold, fontSize: 23, lineHeight: 31 },
  authTitle: { fontFamily: fonts.extraBold, fontSize: 22, lineHeight: 30 },
  profileName: { fontFamily: fonts.extraBold, fontSize: 20, lineHeight: 27 },
  appBarTitle: { fontFamily: fonts.extraBold, fontSize: 16.5, lineHeight: 23 },
  cardTitle: { fontFamily: fonts.extraBold, fontSize: 15, lineHeight: 21 },
  buttonLg: { fontFamily: fonts.extraBold, fontSize: 13.5, lineHeight: 19 },
  bodySm: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17.5 },
  field: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17.5 },
  buttonSm: { fontFamily: fonts.extraBold, fontSize: 11.5, lineHeight: 16 },
  micro: { fontFamily: fonts.semiBold, fontSize: 11, lineHeight: 15.5 },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 10.5, lineHeight: 15 },
  meta: { fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 15 },
  dockLabel: { fontFamily: fonts.medium, fontSize: 9.5, lineHeight: 13.5 },
} as const;

/** Android guidance for touch targets. */
export const minTouchSize = 48;
