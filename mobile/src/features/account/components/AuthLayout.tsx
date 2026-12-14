import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { Button } from "@/shared/ui/Button";
import { colors, spacing } from "@/shared/ui/theme";

type Props = {
  /** The approved v2 heading, also used as the accessible screen name. */
  title: string;
  /** One sentence under the title. */
  lead?: string;
  /** Reads the title out when it appears, for a result that replaces the screen (AUTH02 verified). */
  announceTitle?: boolean;
  children: ReactNode;
  onBack?: () => void;
};

/**
 * The frame of the account screens before sign-in (AUTH01–AUTH05), v2 `BrandHeader` and `Body`
 * (Figma 166:2903, 166:2979, #278): the brand and the title on a paper band with a rounded lower
 * edge, then the content on the cream screen. The band scrolls with the content, so a 200% title
 * never covers the form.
 */
export function AuthLayout({ title, lead, announceTitle = false, children, onBack }: Props) {
  return (
    // Below the status bar and the notch, as the approved frames place the title.
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View accessibilityLiveRegion={announceTitle ? "polite" : "none"}>
          <BrandHeader variant="auth" title={title} subtitle={lead} />
          {onBack ? <Button variant="neutral" size="sm" title="Quay lại" onPress={onBack} /> : null}
        </View>
        <View style={styles.body}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, backgroundColor: colors.background },
  body: { flexGrow: 1, gap: spacing.md, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.lg },
});
