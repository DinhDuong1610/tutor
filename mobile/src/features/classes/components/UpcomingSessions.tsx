import type { components } from "@tutorbridge/api-client";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MiniPaperCal } from "@/shared/ui/MiniPaperCal";
import { StatusPill } from "@/shared/ui/StatusPill";
import { LinkButton } from "@/shared/ui/LinkButton";
import { QueryBody, type QueryState } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { SessionCard } from "@/shared/ui/SessionCard";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useTutorName } from "../api";
import { dateBlock, vietnamDay } from "../weeks";
import { formatTime } from "@tutorbridge/shared";

type ClassPage = { items: components["schemas"]["ClassListItem"][] };
type ClassListItem = components["schemas"]["ClassListItem"];
type Upcoming = ClassListItem & { nextSession: NonNullable<ClassListItem["nextSession"]> };

/** At most three, PH01 "Tối đa 3 buổi sắp tới". */
const LIMIT = 3;

/**
 * Đính's proposal A (#14 Q1, 01/12/2026): one line per class, its next session from listClasses, at most three
 * classes, the earliest first. "Xem lịch" opens CL02 of the class whose session is nearest.
 */
export function upcoming(items: readonly ClassListItem[]): Upcoming[] {
  return items
    .filter((item): item is Upcoming => item.class.state !== "ENDED" && item.nextSession !== null)
    .sort((a, b) => Date.parse(a.nextSession.during.start) - Date.parse(b.nextSession.during.start))
    .slice(0, LIMIT);
}

type Props = {
  query: QueryState<ClassPage>;
  /** Opens CL02 of a class. */
  onSessions: (classId: string) => void;
} & ({ role: "PARENT"; childName: string } | { role: "TUTOR" });

/** Block "Buổi sắp tới" of PH01 and GS01, with the frames' words for each side. */
export function UpcomingSessions(props: Props) {
  const { query, onSessions } = props;
  const parent = props.role === "PARENT";
  return (
    <View style={styles.section}>
      <SectionHeader title={parent ? "Buổi sắp tới" : "Buổi dạy sắp tới"} meta={parent ? undefined : "Ẩn tên HS (OP-25)"} />
      <QueryBody query={query}>
        {(page) => {
          const rows = upcoming(page.items);
          if (rows.length === 0) {
            return (
              <Text style={styles.muted}>
                {parent
                  ? "Chưa có buổi học nào. Lịch sẽ hiện ở đây sau khi gia sư chấp nhận đề nghị và lớp được chốt."
                  : "Chưa có buổi học nào. Buổi sẽ hiện ở đây sau khi bạn chấp nhận đề nghị."}
              </Text>
            );
          }
          return (
            <View style={parent ? styles.list : styles.teachSheet}>
              {rows.map((row) =>
                parent ? (
                  <ParentRow key={row.class.id} row={row} childName={props.childName} onPress={() => onSessions(row.class.id)} />
                ) : (
                  <TutorRow key={row.class.id} row={row} onPress={() => onSessions(row.class.id)} />
                ),
              )}
              <LinkButton
                title={parent ? `Xem lịch của ${props.childName}` : "Xem lịch dạy"}
                align="start"
                onPress={() => onSessions(rows[0].class.id)}
              />
            </View>
          );
        }}
      </QueryBody>
    </View>
  );
}

function TutorRow({ row, onPress }: { row: Upcoming; onPress: () => void }) {
  const { start, end } = row.nextSession.during;
  const date = dateBlock(vietnamDay(start));
  const time = `${formatTime(start)}–${formatTime(end)}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${date.weekday} ${date.day} ${date.month}, ${time}. ${row.class.durationMinutes} phút, lớp Toán 8 đại số. Đã chốt`} onPress={onPress} style={styles.teachRow}>
    <MiniPaperCal size="sm" weekday={date.weekday} day={date.day} />
    <View style={styles.teachCopy}><Text style={styles.time}>{time}</Text><Text style={styles.meta}>{`Buổi ${row.nextSession.ordinal} · Toán 8 đại số (trực tuyến)`}</Text></View>
    <StatusPill label="Đã chốt" variant="soft" />
  </Pressable>;
}

/** Figma 18:471 "90 phút, Minh An học với Nguyễn Thị Lan"; without the tutor's name "với …" is left out, as on CL01. */
function ParentRow({ row, childName, onPress }: { row: Upcoming; childName: string; onPress: () => void }) {
  const tutorName = useTutorName(row.class.tutorId).data;
  const detail = `${row.class.durationMinutes} phút, ${childName} học${tutorName ? ` với ${tutorName}` : ""}`;
  return <Row row={row} detail={detail} onPress={onPress} />;
}

function Row({ row, detail, onPress }: { row: Upcoming; detail: string; onPress: () => void }) {
  const { start, end } = row.nextSession.during;
  return (
    <SessionCard
      variant="scheduled"
      date={dateBlock(vietnamDay(start))}
      time={`${formatTime(start)}–${formatTime(end)}`}
      detail={detail}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  teachSheet: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 4 },
  teachRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.rule },
  teachCopy: { flex: 1, gap: 3 },
  time: { ...typography.rowTitle, color: colors.text },
  meta: { ...typography.meta, color: colors.textMuted },
  section: { gap: spacing.sm },
  list: { gap: spacing.sm },
  muted: { ...typography.body, color: colors.textMuted },
});
