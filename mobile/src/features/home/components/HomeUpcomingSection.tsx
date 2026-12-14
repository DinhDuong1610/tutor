import { formatTime } from "@tutorbridge/shared";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { components } from "@tutorbridge/api-client";
import { useTutorName } from "@/features/classes/api";
import { upcoming } from "@/features/classes/components/UpcomingSessions";
import { Button } from "@/shared/ui/Button";
import { Icon } from "@/shared/ui/Icon";
import { MiniPaperCal } from "@/shared/ui/MiniPaperCal";
import { QueryBody, type QueryState } from "@/shared/ui/QueryScreen";
import { StatusPill } from "@/shared/ui/StatusPill";
import { TicketCard } from "@/shared/ui/TicketCard";
import { colors, fonts, minTouchSize, radius, shadows, spacing, typography } from "@/shared/ui/theme";
import { miniCalParts } from "../format";
import { AvatarBadge, SectionHeading } from "./v2Primitives";

type ClassListItem = components["schemas"]["ClassListItem"];
type ClassPage = { items: ClassListItem[] };
type Upcoming = ClassListItem & { nextSession: NonNullable<ClassListItem["nextSession"]> };

type Props = {
  childName: string;
  query: QueryState<ClassPage>;
  onSessions: (classId: string) => void;
};

/**
 * PH01 "BUỔI HỌC SẮP TỚI" block (Figma `88:28`, `screens.md` lines 22-23):
 * nearest class renders as a perforated `TicketCard` with `MiniPaperCal`, `StatusPill`,
 * session chip, tutor summary and tactile CTA; up to 2 extra upcoming classes render below.
 */
export function HomeUpcomingSection({ childName, query, onSessions }: Props) {
  const rows = query.data && !query.isError ? upcoming(query.data.items) : [];
  return (
    <View style={styles.section}>
      <SectionHeading
        label="BUỔI HỌC SẮP TỚI"
        accessibilityLabel="Buổi học sắp tới"
        right={rows.length > 0 ? { kind: "link", text: "Lịch tuần ›" } : undefined}
        onPressRight={rows.length > 0 ? () => onSessions(rows[0].class.id) : undefined}
        rightAccessibilityLabel={`Xem lịch của ${childName}`}
      />
      <QueryBody query={query}>
        {(page) => {
          const items = upcoming(page.items);
          if (items.length === 0) {
            return (
              <TicketCard tone="info" stub={<View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}><Icon name="event" color={colors.info} size={24} /><Text style={styles.emptyText}>Chưa có lịch học sắp tới</Text></View>} body={
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  Chưa có buổi học nào. Lịch sẽ hiện ở đây sau khi gia sư chấp nhận đề nghị và lớp được chốt.
                </Text>
              </View>} />
            );
          }
          const [nearest, ...others] = items;
          return (
            <View style={styles.list}>
              <NearestSessionTicket row={nearest} childName={childName} onOpen={() => onSessions(nearest.class.id)} />
              {others.map((row) => (
                <NextSessionMini key={row.class.id} row={row} childName={childName} onOpen={() => onSessions(row.class.id)} />
              ))}
            </View>
          );
        }}
      </QueryBody>
    </View>
  );
}

function NearestSessionTicket({ row, childName, onOpen }: { row: Upcoming; childName: string; onOpen: () => void }) {
  const tutorName = useTutorName(row.class.tutorId).data;
  const { start, end } = row.nextSession.during;
  const cal = miniCalParts(start);
  const titleText = row.class.goal.trim() ? `Toán 8 · ${row.class.goal.trim()}` : "Toán 8 · Đại số";
  const detailLine = tutorName
    ? `Gia sư ${tutorName} · ${row.class.durationMinutes} phút, ${childName} học trực tuyến`
    : `${row.class.durationMinutes} phút, ${childName} học · Học trực tuyến`;

  return (
    <TicketCard
      tone="info"
      stub={
        <View style={styles.stubRow}>
          <MiniPaperCal size="md" tone="accent" weekday={cal.weekday} day={cal.day} />
          <View style={styles.stubInfo}>
            <View style={styles.stubTop}>
              <Text style={styles.stubTime}>{`${formatTime(start)} – ${formatTime(end)}`}</Text>
              <StatusPill label="Đã chốt" variant="card" />
            </View>
            <View style={styles.stubChips}>
              <View style={styles.sessionChip}>
                <Text style={styles.sessionChipText}>{`Buổi ${row.nextSession.ordinal}`}</Text>
              </View>
              <Text style={styles.stubDuration}>{`${row.class.durationMinutes} phút · Giờ VN`}</Text>
            </View>
          </View>
        </View>
      }
      body={
        <View style={styles.ticketBody}>
          <View style={styles.tutorRow}>
            <AvatarBadge name={tutorName ?? "Gia sư"} size={38} tone="accent" />
            <View style={styles.tutorCopy}>
              <Text numberOfLines={2} style={styles.classTitle}>
                {titleText}
              </Text>
              <Text style={styles.tutorSub}>{detailLine}</Text>
            </View>
          </View>
          <Button
            variant="secondary"
            size="md"
            title="Xem chi tiết buổi học"
            trailingChevron
            fullWidth
            onPress={onOpen}
          />
        </View>
      }
    />
  );
}

function NextSessionMini({ row, childName, onOpen }: { row: Upcoming; childName: string; onOpen: () => void }) {
  const tutorName = useTutorName(row.class.tutorId).data;
  const { start, end } = row.nextSession.during;
  const cal = miniCalParts(start);
  const subtitle = `${row.class.durationMinutes} phút, ${childName} học${tutorName ? ` với ${tutorName}` : ""}`;
  const label = `${cal.shortWeekday} ${cal.dayMonth}, ${formatTime(start)}–${formatTime(end)}. ${subtitle}. Đã chốt`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onOpen}
      style={({ pressed }) => [styles.miniCard, pressed && styles.miniCardPressed]}
    >
      <MiniPaperCal size="sm" tone="info" weekday={cal.weekday} day={cal.day} />
      <View style={styles.miniCopy}>
        <Text style={styles.miniTitle}>{`${formatTime(start)} – ${formatTime(end)} · Buổi ${row.nextSession.ordinal}`}</Text>
        <Text numberOfLines={2} style={styles.miniSub}>
          {subtitle}
        </Text>
      </View>
      <Text style={styles.miniChevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  list: { gap: 10 },
  emptyCard: { paddingVertical: 14, paddingHorizontal: 14 },
  emptyText: { ...typography.bodySm, color: colors.textMuted },
  stubRow: { flexDirection: "row", alignItems: "center", gap: 13 },
  stubInfo: { flex: 1, minWidth: 0, gap: 6 },
  stubTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  stubTime: { ...typography.heading, lineHeight: 25, color: colors.text, fontVariant: ["tabular-nums"] },
  stubChips: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  sessionChip: {
    backgroundColor: colors.secondarySurface,
    borderRadius: radius.xs,
    paddingVertical: 2,
    paddingHorizontal: 7,
  },
  sessionChipText: { ...typography.micro, fontFamily: fonts.bold, color: colors.secondaryText },
  stubDuration: { ...typography.micro, fontFamily: fonts.medium, color: colors.textMuted },
  ticketBody: { gap: 12 },
  tutorRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  tutorCopy: { flex: 1, minWidth: 0, gap: 2 },
  classTitle: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 19.5, color: colors.text },
  tutorSub: { ...typography.caption, fontFamily: fonts.regular, color: colors.textMuted },
  miniCard: {
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    boxShadow: shadows.paper,
  },
  miniCardPressed: { backgroundColor: colors.field },
  miniCopy: { flex: 1, minWidth: 0, gap: 2 },
  miniTitle: { ...typography.rowTitle, color: colors.text, fontVariant: ["tabular-nums"] },
  miniSub: { ...typography.meta, color: colors.textMuted },
  miniChevron: { fontFamily: fonts.bold, fontSize: 16, color: colors.textFaint, paddingHorizontal: 2 },
});
