// Tài khoản (#205): the list at the root of the "Tài khoản" tab. Đính, #192 (22/11/2026) and #205 (01/12/2026):
// a list of items, built from the v2 components without a frame; the differences go in the screen file.
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { PaperCard } from "@/shared/ui/PaperCard";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { colors, minTouchSize, spacing, typography } from "@/shared/ui/theme";

export type AccountItem = { key: string; title: string; icon: IconName; onPress: () => void };

/**
 * One paper card with a row per item; each row is a button named by its title, at least 48 tall. No child
 * switcher here (05: every parent screen but Tài khoản).
 */
export function AccountMenuScreen({ items }: { items: AccountItem[] }) {
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.container}>
        <BrandHeader variant="editorial" title="Tài khoản" titleSize={23} />
        <ScrollView contentContainerStyle={styles.content}>
          <PaperCard style={styles.card}>
            {items.map((item, index) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={item.title}
                onPress={item.onPress}
                style={({ pressed }) => [styles.row, index > 0 && styles.divided, pressed && styles.pressed]}
              >
                <View style={styles.icon}><Icon name={item.icon} color={colors.primary} size={22} /></View>
                <Text style={styles.title}>{item.title}</Text>
              </Pressable>
            ))}
          </PaperCard>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, gap: spacing.md },
  content: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  icon: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  card: { paddingVertical: 0, gap: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: minTouchSize, paddingVertical: spacing.sm },
  divided: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { backgroundColor: colors.accentSurface },
  title: { ...typography.bodyStrong, color: colors.text, flex: 1 },
});
