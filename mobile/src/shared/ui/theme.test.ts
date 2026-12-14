import { colors, fonts, radius, shadows, spacing, typography } from "./theme";

// The mobile tsconfig has no Node types on purpose (app code runs on Hermes, not Node), so this
// test declares only the two calls it makes. Jest itself runs in Node.
declare const __dirname: string;
const { readFileSync } = jest.requireActual<{ readFileSync(path: string, encoding: "utf8"): string }>("fs");
const { join } = jest.requireActual<{ join(...parts: string[]): string }>("path");

// The "Mobile v2" section of docs/design/ui/02-nen-thiet-ke.md is the shared source of Figma and
// mobile (#278); the web keeps the v1 tables below it. These tests fail when theme.ts drifts from it.
const fullDoc = readFileSync(join(__dirname, "../../../../docs/design/ui/02-nen-thiet-ke.md"), "utf8");
const start = fullDoc.indexOf("## Mobile v2");
const doc = fullDoc.slice(start, fullDoc.indexOf("\n## ", start + 1));

/** Rows of the color table: | `figma` or (note) | `mobile` | `#value` | use | */
function documentedColors(): Record<string, string> {
  const rows = [...doc.matchAll(/^\| [^|]+\| `(\w+)` \| `(#[0-9A-F]{6})` \|/gm)];
  return Object.fromEntries(rows.map(([, name, value]) => [name, value]));
}

/** WCAG 2.1 contrast ratio of two `#RRGGBB` colors. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("theme tokens", () => {
  it("keeps the Figma illustration palette separate from semantic colors (FK-16)", () => {
    expect(colors.illusLeaf).toBe("#7CA854");
    expect(colors.illusLeafLight).toBe("#92BC68");
    expect(colors.illusBookBlue).toBe("#86B1D6");
    expect(colors.illusClock).toBe("#EA812C");
    expect(colors.illusInk).toBe("#4B80B3");
    expect(colors.primary).toBe("#B04D0A");
  });
  it("has exactly the colors of the design table", () => {
    const documented = documentedColors();
    expect(Object.keys(documented).length).toBeGreaterThan(10);
    expect(colors).toEqual(documented);
  });

  it("keeps text at 4.5:1 and input edges at 3:1 on the backgrounds they sit on (WCAG 2.1 AA)", () => {
    const text: [string, string][] = [
      ["text", "background"], ["text", "surface"], ["text", "card"], ["text", "secondarySurface"],
      ["textMuted", "background"], ["textMuted", "surface"], ["textMuted", "card"], ["textMuted", "secondarySurface"],
      ["primary", "background"], ["primary", "surface"], ["primary", "card"], ["primary", "infoSurface"], ["primary", "accentSurface"],
      ["onPrimary", "primary"], ["onPrimary", "primaryPressed"], ["onPrimary", "success"],
      ["info", "infoSurface"], ["success", "successSurface"], ["warning", "warningSurface"], ["danger", "dangerSurface"],
      // v2 (FK-16) pairs that carry text
      ["secondaryText", "secondarySurface"], ["successStrong", "successSoft"], ["successStrong", "card"],
      ["text", "field"], ["textMuted", "field"], ["text", "paperNote"], ["text", "brandBar"], ["textMuted", "brandBar"],
      ["primary", "accentSoft"], ["info", "infoSoft"], ["text", "warnSoft"], ["onPrimary", "successStrong"],
    ];
    for (const [fg, bg] of text) {
      expect({ fg, bg, ok: contrast(colors[fg as keyof typeof colors], colors[bg as keyof typeof colors]) >= 4.5 }).toEqual({ fg, bg, ok: true });
    }
    for (const bg of ["background", "surface", "card"] as const) {
      expect(contrast(colors.border, colors[bg])).toBeGreaterThanOrEqual(3);
    }
  });

  it("uses the approved radius and spacing scale", () => {
    expect(radius).toEqual({ xs: 6, sm: 8, field: 11, md: 12, button: 13, lg: 18, card: 20, sheet: 22, dock: 24, hero: 26, full: 999 });
    expect(spacing).toEqual({ xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48, section: 13 });
  });

  it("has a shadow for each effect of the depth table", () => {
    const depth = doc.slice(doc.indexOf("### Độ nổi"));
    const documented = [...depth.matchAll(/^\| `PC \/ [^`]+` \| `(\w+)` \|/gm)].map(([, name]) => name);
    expect(Object.keys(shadows).sort()).toEqual(documented.sort());
  });

  it("has the sizes and line heights of the type table", () => {
    // | `PC / Display` | `title` | 28 / 36 | 800 | ...
    const rows = [...doc.matchAll(/^\| `[^`]+`[^|]*\| `(\w+)` \| (\d+(?:\.\d+)?) \/ (\d+(?:\.\d+)?)[^|]*\| (\d{3}) \|/gm)];
    const documented = Object.fromEntries(rows.map(([, name, size, line, weight]) => [name, { size: +size, line: +line, weight }]));
    const weightOf = {
      [fonts.regular]: "400",
      [fonts.medium]: "500",
      [fonts.semiBold]: "600",
      [fonts.bold]: "700",
      [fonts.extraBold]: "800",
    };
    const actual = Object.fromEntries(
      Object.entries(typography).map(([name, style]) => [name, { size: style.fontSize, line: style.lineHeight, weight: weightOf[style.fontFamily] }]),
    );
    expect(Object.keys(documented)).toHaveLength(22);
    expect(actual).toEqual(documented);
  });

  it("sets each weight as its own Be Vietnam Pro family, never fontWeight", () => {
    const families: string[] = Object.values(fonts);
    for (const style of Object.values(typography)) {
      expect(families).toContain(style.fontFamily);
      expect(style).not.toHaveProperty("fontWeight");
    }
    expect(families).toEqual([
      "BeVietnamPro_400Regular",
      "BeVietnamPro_500Medium",
      "BeVietnamPro_600SemiBold",
      "BeVietnamPro_700Bold",
      "BeVietnamPro_800ExtraBold",
    ]);
  });
});
