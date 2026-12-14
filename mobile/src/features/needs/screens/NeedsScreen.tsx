// PH03 Danh sách và phiên bản nhu cầu (UC04, FR-04). Thiết kế: docs/design/ui/screens/PH03.md
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useStudents } from "@/features/students/api";
import { SectionHeading } from "@/features/home/components/v2Primitives";
import { BrandHeader } from "@/shared/ui/BrandHeader";
import { studentChoices, useSelectedStudent } from "@/features/students/selection";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import { QueryBody, QueryScreen } from "@/shared/ui/QueryScreen";
import { StudentSwitcher } from "@/shared/ui/StudentSwitcher";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useFirstOffers, useNeeds, useTutorNames } from "../api";
import { NeedCardView, TextAction } from "../components/NeedCardView";
import { knownFreeTime } from "../freeTime";
import { useStudentCalendar } from "@/features/calendar/api";
import { readWeek, vietnamDate } from "@/features/calendar/weekly";
import { hasOpenNeed, needCard, offerFactsByNeed, type Need, type NeedAction } from "../summary";

type Props = {
  onAddStudent: () => void;
  onManageStudents: () => void;
  /** PH04 for a new need. PH04 takes the child being viewed (06: not changeable in the form). */
  onCreate: () => void;
  onAction: (action: NeedAction) => void;
};

type StudentItem = { id: string; displayName: string; grade: number };

export function NeedsScreen(props: Props) {
  const students = useStudents();
  return (
    <QueryScreen title="Nhu cầu học tập" header={<></>} query={students} placesStaleNotice>
      {(data, staleNotice) => <Needs {...props} items={data.pages.flatMap((page) => page.items)} staleNotice={staleNotice} />}
    </QueryScreen>
  );
}

function Needs({ items, staleNotice, onAddStudent, onManageStudents, onCreate, onAction }: Props & { items: StudentItem[]; staleNotice: ReactNode }) {
  const { selected, select } = useSelectedStudent(items);

  if (!selected) {
    // Without a child every parent tab leads to PH02 with this reminder (05-dieu-huong-luong.md); PH01's words.
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <BrandHeader variant="editorial" title="Nhu cầu học tập" titleSize={23} />
        {staleNotice}
        <Notice tone="info" message="Tạo hồ sơ cho con trước. Mọi việc tìm gia sư, lịch và lớp đều gắn với một con." />
        <Button title="Thêm hồ sơ con" onPress={onAddStudent} />
      </ScrollView>
    );
  }

  const switcher = (
    <StudentSwitcher variant="chip" choices={studentChoices(items)} selectedId={selected.id} onSelect={select} onManage={onManageStudents} onAddStudent={onAddStudent} />
  );
  return (
    // Keyed by the child: changing child starts a fresh list, never the previous child's (AC-UC02-01).
    <ChildNeeds
      key={selected.id}
      student={selected}
      header={switcher}
      staleNotice={staleNotice}
      onCreate={onCreate}
      onAction={onAction}
    />
  );
}

function ChildNeeds({
  student,
  header,
  staleNotice,
  onCreate,
  onAction,
}: {
  student: StudentItem;
  header: ReactNode;
  staleNotice: ReactNode;
  onCreate: () => void;
  onAction: (action: NeedAction) => void;
}) {
  const needs = useNeeds(student.id);
  // The child's free time is the child's calendar (#16 Q1): a draft card names it in "Cần thêm" once the
  // calendar is known to hold none. Loading or failing leaves it unsaid, as the counts below, even with an
  // older read cached.
  const calendar = useStudentCalendar(student.id);
  const freeTime = knownFreeTime(calendar);
  // Counts and names on the cards. Loading them is not needed to read the list, so a failure only
  // leaves those words out; the cards and their actions stay.
  const offers = useFirstOffers().data?.items ?? [];
  const loaded: Need[] = needs.data?.pages.flatMap((page) => page.items) ?? [];
  // Names only for the closed needs on screen: the first page of offers spans every child and class.
  const closedIds = new Set(loaded.filter((need) => need.status === "CLOSED").map((need) => need.id));
  const tutorNames = useTutorNames(offers.filter((offer) => closedIds.has(offer.needId)));
  const isEmpty = needs.data !== undefined && loaded.length === 0;
  // The open need is the newest one: a child gets a new need only after the last one closed (#16 Q4).
  const canCreate = needs.data !== undefined && !hasOpenNeed(loaded);

  return (
    <View style={styles.area}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <BrandHeader
          variant="editorial"
          title="Nhu cầu học tập"
          titleSize={23}
          eyebrow={`Hồ sơ học tập · ${student.displayName}`}
          right={header}
          action={<Button size="sm" title="+ Tạo mới" disabled={!canCreate} onPress={onCreate} />}
        />
        <View style={styles.padded}>
          {staleNotice}
          <QueryBody
            query={needs}
            empty={{
              when: () => isEmpty,
              message: `${student.displayName} chưa có nhu cầu học kèm. Tạo nhu cầu để bắt đầu tìm gia sư.`,
            }}
          >
            {() => {
              const facts = offerFactsByNeed(offers, tutorNames);
              return (
                <View style={styles.list}>

                  {loaded.some((need) => need.status === "CONFIRMED") ? <SectionHeading label="ĐANG HOẠT ĐỘNG" right={offers.some((offer) => offer.state === "PENDING" && loaded.some((need) => need.id === offer.needId && need.status === "CONFIRMED")) ? {kind: "badge", text: `${offers.filter((offer) => offer.state === "PENDING" && loaded.some((need) => need.id === offer.needId && need.status === "CONFIRMED")).length} đề nghị chờ`, tone: "accent"} : undefined} /> : null}
                  {loaded.filter((need) => need.status === "CONFIRMED").map((need) => (
                    <NeedCardView key={need.id} draft={need.draft} pending={facts.get(need.id)?.pending} week={calendar.data && !calendar.isError ? readWeek(calendar.data.data.windows, need.draft.cycleStartDate ?? vietnamDate(new Date())).available : undefined} card={needCard(need, facts.get(need.id) ?? { pending: 0 }, freeTime)} onAction={onAction} />
                  ))}
                  {loaded.some((need) => need.status !== "CONFIRMED") ? <SectionHeading label="BẢN NHÁP & LỊCH SỬ" right={{kind: "note", text: `${loaded.filter((need) => need.status !== "CONFIRMED").length} mục`}} /> : null}
                  {loaded.filter((need) => need.status !== "CONFIRMED").map((need) => (
                    <NeedCardView key={need.id} card={needCard(need, facts.get(need.id) ?? { pending: 0 }, freeTime)} onAction={onAction} />
                  ))}
                  {needs.hasNextPage ? (
                    <TextAction
                      title="Xem thêm"
                      disabled={needs.isFetchingNextPage}
                      onPress={() => void needs.fetchNextPage()}
                    />
                  ) : null}
                </View>
              );
            }}
          </QueryBody>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Undoes QueryScreen's padding so the switcher bar and the sticky bar span the screen, as in Figma;
  // the rest keeps the padding.
  area: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  scroll: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: spacing.md },
  padded: { paddingHorizontal: spacing.md },
  list: { gap: spacing.md },
  lead: { ...typography.body, color: colors.textMuted },
});
