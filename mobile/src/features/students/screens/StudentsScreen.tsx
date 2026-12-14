// PH02 Hồ sơ các con: danh sách (UC02, FR-03). Thiết kế: docs/design/ui/v2/screens.md & PH02-figma.png
import { useQueryClient } from "@tanstack/react-query";
import type { components } from "@tutorbridge/api-client";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { PaperSheet, SectionHeading, SheetDivider } from "@/features/home/components/v2Primitives";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { Button } from "@/shared/ui/Button";
import { DashedAddCard } from "@/shared/ui/DashedAddCard";
import { Notice } from "@/shared/ui/Notice";
import { ProgressRing } from "@/shared/ui/ProgressRing";
import { useAllClasses, useSessions } from "@/features/classes/api";
import { isLostAccess, QueryScreen } from "@/shared/ui/QueryScreen";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, fonts, minTouchSize, radius, shadows, spacing, typography } from "@/shared/ui/theme";
import { savedStudentKey, useStudents } from "../api";
import { ParentStudentHeaderChip } from "../components/ParentStudentHeaderChip";
import { useOptionalSelectedStudent } from "../selection";

type Student = components["schemas"]["Student"];

type Props = {
  onBack: () => void;
  onAdd: () => void;
  onEdit: (studentId: string) => void;
  onNeeds?: (studentId: string) => void;
  onSecurity?: () => void;
  onPrivacy?: () => void;
  /** Id of the profile just saved. Its name is read from the list, never passed in the route. */
  savedId?: string;
};

export function StudentsScreen({ onBack, onAdd, onEdit, onNeeds, onSecurity, onPrivacy, savedId }: Props) {
  const students = useStudents();
  const queryClient = useQueryClient();
  // Confirmed by the server when it was created, so the notice shows even if the list fails to reload.
  const confirmed = savedId ? queryClient.getQueryData<Student>(savedStudentKey(savedId)) : undefined;
  const loadedItems = isLostAccess(students.error) ? [] : students.data?.pages.flatMap((page) => page.items) ?? [];

  const header = (
    <View style={styles.headerShell}>
      <BrandHeader
        variant="editorial"
        title="Hồ sơ các con"
        titleSize={23}
        eyebrow="Tài khoản Phụ huynh"
        right={loadedItems.length > 0 ? <ParentStudentHeaderChip onManageStudents={() => undefined} onAddStudent={onAdd} /> : undefined}
        action={loadedItems.length > 0 ? <Button size="sm" title="+ Thêm con" onPress={onAdd} /> : undefined}
      />
    </View>
  );

  return (
    <QueryScreen title="Hồ sơ các con" onBack={onBack} header={header} placesStaleNotice query={students}>
      {(data, staleNotice) => {
        const items = data.pages.flatMap((page) => page.items);
        // The list holds the latest name when it loaded; otherwise the profile the server confirmed.
        const saved = (savedId ? items.find((item) => item.id === savedId) : undefined) ?? confirmed;

        const topNotices = (
          <>
            {staleNotice}
            {saved ? <Notice tone="success" message={`Đã lưu hồ sơ ${saved.displayName}.`} /> : null}
          </>
        );

        if (items.length === 0) {
          return (
            <View style={styles.fill}>
              <ScrollView contentContainerStyle={styles.content}>
                {topNotices}
                <Notice tone="info" message="Chưa có hồ sơ con nào. Tạo hồ sơ cho con để bắt đầu tìm gia sư." />
              </ScrollView>
              <StickyActionBar>
                <Button title="Thêm hồ sơ con" onPress={onAdd} />
              </StickyActionBar>
            </View>
          );
        }

        return (
          <ScrollView contentContainerStyle={styles.list}>
            {topNotices}
            <SectionHeading
              label="ĐANG THEO HỌC"
              accessibilityLabel="Đang theo học"
              right={{ kind: "note", text: `${items.length} học sinh` }}
            />
            {items.map((student) => (
              <ChildCard
                key={student.id}
                student={student}
                onEdit={() => onEdit(student.id)}
                onNeeds={onNeeds ? () => onNeeds(student.id) : undefined}
              />
            ))}
            {students.hasNextPage ? (
              <Button
                variant="secondary"
                title="Xem thêm"
                busy={students.isFetchingNextPage}
                onPress={() => void students.fetchNextPage()}
              />
            ) : null}
            <DashedAddCard label="+ Thêm hồ sơ con khác" size="lg" onPress={onAdd} />

            {onSecurity || onPrivacy ? (
              <View style={styles.settingsBlock}>
                <SectionHeading label="CÀI ĐẶT TÀI KHOẢN" accessibilityLabel="Cài đặt tài khoản" />
                <PaperSheet style={styles.settingsSheet}>
                  {onSecurity ? (
                    <SettingsRow label="Bảo mật & phiên đăng nhập" onPress={onSecurity} />
                  ) : null}
                  {onSecurity && onPrivacy ? <SheetDivider /> : null}
                  {onPrivacy ? (
                    <SettingsRow label="Quyền dữ liệu và điều khoản" onPress={onPrivacy} />
                  ) : null}
                </PaperSheet>
              </View>
            ) : null}
          </ScrollView>
        );
      }}
    </QueryScreen>
  );
}

/**
 * v2 ChildCard (`screens.md` line 38, PH02-figma.png).
 * Reads the current class and its confirmed sessions for the ring; without those reads the avatar keeps
 * its initial and announces that progress is unavailable. Never invents counts or tutor names.
 */
function ChildCard({
  student,
  onEdit,
  onNeeds,
}: {
  student: Student;
  onEdit: () => void;
  onNeeds?: () => void;
}) {
  const goal = student.shortGoal?.trim() ?? "";
  const selectedCtx = useOptionalSelectedStudent([student]);
  const initial = student.displayName.replace(/^(\s*\[[^\]]*\])+\s*/, "").trim().charAt(0).toUpperCase() || "H";
  const classes = useAllClasses(student.id);
  const activeClass = !classes.isError ? classes.data?.items.find((item) => item.class.state === "ACTIVE" || item.class.state === "WAITING")?.class : undefined;

  return (
    <PaperSheet style={styles.card}>
      <View style={styles.cardTop}>
        {activeClass ? <ChildProgress classId={activeClass.id} initial={initial} /> : <ProgressRing size={44} tone="success" progress={0} label={initial} accessibilityLabel={`Hồ sơ ${student.displayName}, chưa có số liệu tiến độ`} />}
        <View style={styles.cardMeta}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={2}>
              {student.displayName}
            </Text>
            <View style={styles.gradePill}>
              <Text style={styles.gradePillText}>{`Lớp ${student.grade}`}</Text>
            </View>
          </View>
          <Text style={styles.goalText} numberOfLines={3}>
            {activeClass ? `Toán ${student.grade}, đại số${goal ? ` · ${goal}` : ""}` : goal === "" ? "Chưa ghi mục tiêu." : `Mục tiêu: ${goal}`}
          </Text>
        </View>
      </View>

      <SheetDivider />

      <View style={styles.actionsRow}>
        {/* Accessible name identifies whose profile opens while keeping visible label concise. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Sửa hồ sơ ${student.displayName}`}
          onPress={onEdit}
          style={({ pressed }) => [styles.actionBtn, styles.editBtn, pressed && styles.editBtnPressed]}
        >
          <Text style={styles.editText}>Chỉnh sửa hồ sơ</Text>
        </Pressable>

        {onNeeds ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Xem nhu cầu ${student.displayName}`}
            onPress={() => {
              selectedCtx?.select(student.id);
              onNeeds();
            }}
            style={({ pressed }) => [styles.actionBtn, styles.needsBtn, pressed && styles.needsBtnPressed]}
          >
            <Text style={styles.needsText}>{"Xem nhu cầu ›"}</Text>
          </Pressable>
        ) : null}
      </View>
    </PaperSheet>
  );
}

function SettingsRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.settingsRow, pressed && styles.settingsRowPressed]}
    >
      <Text style={styles.settingsLabel}>{label}</Text>
      <Text style={styles.settingsLabel}>›</Text>
    </Pressable>
  );
}

function ChildProgress({ classId, initial }: { classId: string; initial: string }) {
  const sessions = useSessions(classId);
  const known = sessions.data && !sessions.isError;
  const total = known ? sessions.data.filter((session) => session.state !== "CANCELLED").length : 0;
  const completed = known ? sessions.data.filter((session) => session.resultState === "COMPLETED").length : 0;
  return <ProgressRing size={44} tone="success" progress={total ? completed / total : 0} label={total ? `${completed}/${total}` : initial} accessibilityLabel={total ? `${completed} trên ${total} buổi đã xác nhận` : "Chưa có số liệu tiến độ"} />;
}

const styles = StyleSheet.create({
  headerShell: {
    marginHorizontal: -spacing.md,
    gap: 4,
    backgroundColor: colors.background,
  },
  // Lets the action bar reach screen edges inside QueryScreen's padding.
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  content: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  list: { gap: 13, paddingTop: 10, paddingBottom: spacing.lg },
  lead: { ...typography.bodySm, color: colors.textMuted },
  card: {
    borderRadius: radius.card,
    borderColor: colors.cardBorder,
    paddingVertical: 14,
    paddingHorizontal: 15,
    gap: 11,
    boxShadow: shadows.paper,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  cardMeta: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  name: {
    fontFamily: fonts.extraBold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
    flexShrink: 1,
  },
  gradePill: {
    backgroundColor: colors.successSoft,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: radius.full,
  },
  gradePillText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    lineHeight: 14,
    color: colors.successStrong,
  },
  goalText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    borderRadius: 10,
  },
  editBtn: {
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.field,
  },
  editBtnPressed: {
    backgroundColor: colors.surface,
  },
  editText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.text,
  },
  needsBtn: {
    backgroundColor: colors.secondarySurface,
  },
  needsBtnPressed: {
    backgroundColor: colors.infoSurface,
  },
  needsText: {
    fontFamily: fonts.extraBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.info,
  },
  settingsBlock: {
    gap: 8,
    marginTop: 4,
  },
  settingsSheet: {
    borderRadius: radius.lg,
    borderColor: colors.cardBorder,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  settingsRow: {
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 11,
  },
  settingsRowPressed: {
    backgroundColor: colors.field,
  },
  settingsLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    lineHeight: 17,
    color: colors.text,
  },
});
