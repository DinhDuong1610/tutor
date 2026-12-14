// PH04 Nhập nhu cầu học kèm (UC04, UC07, FR-04, FR-19, BR02, BR04). Thiết kế: docs/design/ui/screens/PH04.md
// #70 PR 3a (the need's fields) and PR 3b (the child's free time). "Giờ ưu tiên" has no input yet: Đính moved it to a later PR (#70 Q6, on #265).
import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { StudentPill } from "@/shared/ui/StudentSwitcher";
import { Icon } from "@/shared/ui/Icon";
import { useReplaceStudentCalendar, useStudentCalendar, type CalendarRevision } from "@/features/calendar/api";
import { WeekAvailability } from "@/features/calendar/components/WeekAvailability";
import { readWeek, spreadWeek, vietnamDate, type WeekPattern } from "@/features/calendar/weekly";
import { useStudents } from "@/features/students/api";
import { useSelectedStudent } from "@/features/students/selection";
import { formatThousands } from "@/features/tutor-profile/schemas";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { SectionHeading } from "@/features/home/components/v2Primitives";
import { StepProgressHeader } from "@/shared/ui/StepProgressHeader";
import { Stepper } from "@/shared/ui/Stepper";
import { BudgetSlider } from "@/shared/ui/BudgetSlider";
import { QueryBody, QueryScreen, type QueryState } from "@/shared/ui/QueryScreen";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useNeed, useSaveNeedDraft, type NeedRevision } from "../api";
import { ChoiceGroup } from "../components/ChoiceGroup";
import {
  DURATIONS,
  budgetLabel,
  draftFormSchema,
  startDateHint,
  toDraftInput,
  toFormValues,
  weekdayLabel,
  type DraftForm,
  type DraftFormValues,
} from "../draftForm";
import { FREE_TIME, hasFreeTime, sameWeek, shortfall } from "../freeTime";
import { missingFields } from "../summary";

const TITLE = "Nhập nhu cầu học";
const FIELDS = ["goal", "durationMinutes", "frequencyPer7Days", "budgetVndSession", "cycleStartDate"] as const;
const STALE = "Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại.";

type Child = { id: string; displayName: string; grade: number };
type Common = {
  onBack: () => void;
  /** "Xem lại": PH05 for the saved need (#70 PR 4). */
  onReview: (needId: string) => void;
  /** The clock, so a test can fix "today"; the start date and the free time run from today's Vietnam date. */
  now?: () => Date;
};
type FormProps = {
  child: Child;
  /** The query's newest answer, every render; `null` for a new draft. */
  latest: NeedRevision | null;
  onReload: (() => Promise<{ isSuccess: boolean; data?: NeedRevision }>) | null;
  onReview: (needId: string) => void;
  now: () => Date;
};

/** `/parent/needs/new`: a new draft for the child chosen on PH01 or PH03 (StudentSwitcher). */
export function NewNeedScreen({ onBack, onReview, now = () => new Date() }: Common) {
  const students = useStudents();
  const query: QueryState<Child[]> = { ...students, data: students.data?.pages.flatMap((page) => page.items) };
  return (
    <QueryScreen title={TITLE} header={<StepProgressHeader title={TITLE} stepLabel="Bước 1/2 · Điền thông tin" current={1} total={2} onBack={onBack} right={<SelectedChildPill students={query.data ?? []} />} />} query={query}>
      {(children) => <NewNeed students={children} onReview={onReview} now={now} />}
    </QueryScreen>
  );
}

function SelectedChildPill({ students }: { students: Child[] }) {
  const { selected } = useSelectedStudent(students);
  return selected ? <StudentPill name={selected.displayName} /> : null;
}

function NewNeed({ students, onReview, now }: { students: Child[]; onReview: (needId: string) => void; now: () => Date }) {
  const { selected } = useSelectedStudent(students);
  if (!selected) {
    return <Notice tone="info" message="Chưa có hồ sơ con nào." />;
  }
  return <WithCalendar child={selected} latest={null} onReload={null} onReview={onReview} now={now} />;
}

/** `/parent/needs/[needId]/edit`: the need's current draft, saved against its ETag (INV-23). */
export function EditNeedScreen({ needId, onBack, onReview, now = () => new Date() }: Common & { needId: string }) {
  const need = useNeed(needId);
  const students = useStudents();
  const errors = [need.error, students.error].filter((error) => error !== null);
  const query: QueryState<{ need: NeedRevision; students: Child[] }> = {
    isPending: errors.length === 0 && (need.isPending || students.isPending),
    isError: errors.length > 0,
    error: errors[0] ?? null,
    data: need.data && students.data ? { need: need.data, students: students.data.pages.flatMap((page) => page.items) } : undefined,
    refetch: () => Promise.all([need.refetch(), students.refetch()]),
  };
  return (
    <QueryScreen title={TITLE} header={<StepProgressHeader title={TITLE} stepLabel="Bước 1/2 · Điền thông tin" current={1} total={2} onBack={onBack} right={need.data && students.data ? <StudentPill name={students.data.pages.flatMap((page) => page.items).find((student) => student.id === need.data?.data.studentId)?.displayName ?? "Học sinh"} /> : undefined} />} query={query}>
      {(loaded) => (
        <WithCalendar
          // A child past the first page of 50 is not in the list: the need still opens, without the child's name.
          child={loaded.students.find((child) => child.id === loaded.need.data.studentId) ?? { id: loaded.need.data.studentId, displayName: "", grade: 8 }}
          latest={loaded.need}
          onReload={async () => {
            const result = await need.refetch();
            return { isSuccess: result.isSuccess, data: result.data };
          }}
          onReview={onReview}
          now={now}
        />
      )}
    </QueryScreen>
  );
}

/** The child's calendar loads with the form: its free time is part of the draft PH04 saves (#16 Q1). */
function WithCalendar(props: FormProps) {
  const calendar = useStudentCalendar(props.child.id);
  return (
    <QueryBody query={calendar}>
      {(loaded) => (
        <NeedForm
          {...props}
          calendar={loaded}
          onReloadCalendar={async () => {
            const result = await calendar.refetch();
            return { isSuccess: result.isSuccess, data: result.data };
          }}
        />
      )}
    </QueryBody>
  );
}

function NeedForm({
  child,
  latest,
  onReload,
  onReview,
  now,
  calendar,
  onReloadCalendar,
}: FormProps & {
  /** The child's calendar as loaded; `null` before the first save. */
  calendar: CalendarRevision | null;
  onReloadCalendar: () => Promise<{ isSuccess: boolean; data?: CalendarRevision | null }>;
}) {
  const today = vietnamDate(now());
  const [schema] = useState(() => draftFormSchema(today));
  // The revision the form was filled from, as GS02: a background refetch must not move the ETag under what the
  // parent is typing. It moves to the server's answer after a save, or to the newest one on "Tải lại".
  const [base, setBase] = useState<NeedRevision | null>(latest);
  const [seenEtag, setSeenEtag] = useState<string | null>(latest?.etag ?? null);
  const loadedValues = toFormValues(base?.data.draft ?? { durationMinutes: 90, frequencyPer7Days: 2, cycleStartDate: today });
  const form = useForm<DraftFormValues, unknown, DraftForm>({
    resolver: zodResolver(schema),
    values: loadedValues,
    resetOptions: { keepDirtyValues: true },
  });
  const save = useSaveNeedDraft();
  const otherErrors = useServerErrors(save.error, form.setError, FIELDS);
  const values = useWatch({ control: form.control });
  const hasChanges = FIELDS.some((name) => (values[name] ?? "").trim() !== loadedValues[name]);
  const hasFieldErrors = Object.keys(form.formState.errors).length > 0;
  const stale = save.state === "failed" && save.error?.kind === "stale";

  const newestEtag = latest?.etag ?? null;
  if (newestEtag !== seenEtag) {
    setSeenEtag(newestEtag);
    const safe = !hasChanges && save.state !== "sending" && save.state !== "unknown";
    if (latest && newestEtag !== (base?.etag ?? null) && safe) setBase(latest);
  }

  // The child's free time: the weekly pattern read from the child's calendar, edited, and saved over 56 days
  // (OP-26). Saving replaces the whole calendar, as the approved warning says (#70 Q2); the stored PREFERRED
  // pattern is kept, since PH04 has no input for it yet (#70 Q6).
  const [calendarBase, setCalendarBase] = useState<CalendarRevision | null>(calendar);
  const stored = readWeek(calendarBase?.data.windows ?? [], today);
  const [week, setWeek] = useState<WeekPattern>(stored.available);
  const weekChanged = !sameWeek(week, stored.available);
  const saveCalendar = useReplaceStudentCalendar();
  const calendarStale = saveCalendar.state === "failed" && saveCalendar.error?.kind === "stale";
  const windows = spreadWeek(week, stored.preferred, today);

  // What the fields hold now, if they are valid: "Xem lại" needs a complete draft and enough free time.
  const parsed = schema.safeParse(values);
  const draftNow = parsed.success ? toDraftInput(parsed.data) : null;
  // The checks run on the calendar the server will hold after saving (Đính, #265 review): the pattern spread over
  // 56 days when it is written, else the stored calendar as it is. A stored calendar that falls short of this
  // cycle (it ends early, or has BLOCKED days) while the same pattern spread from today is enough is written too,
  // so the parent is not stuck on "Giờ chưa đủ" with nothing to change; the approved warning above says saving
  // here replaces the whole calendar.
  const storedWindows = calendarBase?.data.windows ?? [];
  const storedFallsShort =
    draftNow !== null &&
    hasFreeTime(windows) &&
    shortfall(windows, draftNow, now()) === null &&
    shortfall(storedWindows, draftNow, now()) !== null;
  const writeCalendar = weekChanged || storedFallsShort;
  const effective = writeCalendar ? windows : storedWindows;
  const missingNow = draftNow ? [...missingFields(draftNow), ...(hasFreeTime(effective) ? [] : [FREE_TIME])] : null;
  const notEnough = draftNow ? shortfall(effective, draftNow, now()) : null;
  const missingSaved = base
    ? [...missingFields(base.data.draft), ...(hasFreeTime(storedWindows) ? [] : [FREE_TIME])]
    : [];
  const busy = save.state === "sending" || saveCalendar.state === "sending";
  const blocked = save.state === "unknown" || stale || saveCalendar.state === "unknown" || calendarStale;
  const unsaved = !base || hasChanges || writeCalendar;
  // Set by the button that started the save: "Xem lại" goes on to PH05 once both saves are confirmed.
  const reviewAfterSave = useRef(false);

  const applyNeed = (saved: NeedRevision) => {
    setBase(saved);
    setSeenEtag(saved.etag);
    form.reset(toFormValues(saved.data.draft));
  };
  // Huy, 28/11/2026: the need first, the child's calendar only once the need is confirmed; a failed calendar
  // save says the need is saved and retries the calendar alone.
  const saveFreeTime = async (need: NeedRevision) => {
    if (writeCalendar) {
      const saved = await saveCalendar.submit({ studentId: child.id, etag: calendarBase?.etag ?? null, windows });
      if (!saved) return;
      setCalendarBase(saved);
      setWeek(readWeek(saved.data.windows, today).available);
    }
    if (reviewAfterSave.current) onReview(need.data.id);
  };
  const submit = (review: boolean) =>
    form.handleSubmit(async (input) => {
      reviewAfterSave.current = review;
      saveCalendar.reset();
      let need = base;
      if (!base || hasChanges) {
        const draft = toDraftInput(input);
        const saved = await save.submit(
          base ? { kind: "update", needId: base.data.id, etag: base.etag, draft } : { kind: "create", studentId: child.id, draft },
        );
        if (!saved) return;
        applyNeed(saved);
        need = saved;
      }
      if (need) await saveFreeTime(need);
    })();
  // A retry after an unknown outcome ends like the press that started it.
  const needCommand = {
    ...save,
    retry: async () => {
      const saved = await save.retry();
      if (!saved) return;
      applyNeed(saved);
      await saveFreeTime(saved);
    },
  };
  const calendarCommand = {
    ...saveCalendar,
    retry: async () => {
      const saved = await saveCalendar.retry();
      if (!saved) return;
      setCalendarBase(saved);
      setWeek(readWeek(saved.data.windows, today).available);
      if (reviewAfterSave.current && base) onReview(base.data.id);
    },
  };
  const reload = async () => {
    if (!onReload) return;
    const result = await onReload();
    if (result.isSuccess && result.data) {
      setBase(result.data);
      setSeenEtag(result.data.etag);
      save.reset();
    }
  };
  // The pattern being edited is kept: only the calendar's base and ETag move to the newest version.
  const reloadCalendar = async () => {
    const result = await onReloadCalendar();
    if (result.isSuccess && result.data !== undefined) {
      setCalendarBase(result.data);
      saveCalendar.reset();
    }
  };

  const goal = (values.goal ?? "").trim();
  const [footerHeight, setFooterHeight] = useState(0);
  const start = parsed.success ? parsed.data.cycleStartDate : undefined;
  const calendarFailed = saveCalendar.state === "failed" || saveCalendar.state === "unknown";

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <ScrollView testID="need-form-scroll" style={{ flex: 1, minHeight: 0 }} contentContainerStyle={[styles.form, { paddingBottom: footerHeight + spacing.lg }]} keyboardShouldPersistTaps="handled">
        {stale ? (
          <Notice tone="warning" message={STALE} action={<Button variant="secondary" title="Tải lại" onPress={() => void reload()} />} />
        ) : null}
        {calendarStale ? (
          <Notice tone="warning" message={STALE} action={<Button variant="secondary" title="Tải lại" onPress={() => void reloadCalendar()} />} />
        ) : null}
        {base && !unsaved && !stale && missingSaved.length > 0 ? (
          <Notice
            tone="warning"
            message={`Đã lưu nháp. Cần thêm: ${missingSaved.join(", ")}. Chưa thể tìm gia sư từ bản nháp.`}
          />
        ) : null}
        {save.state === "confirmed" && !unsaved && !calendarFailed && missingSaved.length === 0 ? (
          <Notice tone="success" message="Đã lưu nháp." />
        ) : null}
        <SectionHeading number="01" label="MỤC TIÊU HỌC KÈM" right={{kind: "note", text: "Toán 8 · Đại số"}} />
        <PaperCard>
          <View style={styles.scope}>
            <Icon name="info" size={12} color={colors.info} />
            <Text style={styles.scopeText}>Phạm vi cố định: Toán 8 · Đại số · Trực tuyến</Text>
          </View>
          <FormTextField
            control={form.control}
            name="goal"
            label="Mục tiêu học kèm"
            hint={`${formatThousands(lengthOf(goal))}/2.000 ký tự, tối thiểu 20.`}
            multiline
          />
          <View style={styles.suggestions}>
            {["Hằng đẳng thức", "Phân thức", "Ôn HK1"].map((suggestion) => {
              const selected = goal.toLocaleLowerCase("vi").includes(suggestion.toLocaleLowerCase("vi"));
              return <Pressable key={suggestion} accessibilityRole="button" accessibilityLabel={`Thêm mục tiêu ${suggestion}`} accessibilityState={{ disabled: selected }} disabled={selected} hitSlop={8} onPress={() => form.setValue("goal", `${goal}${goal ? "; " : ""}${suggestion}`, { shouldDirty: true, shouldValidate: true })} style={[styles.suggestion, selected && styles.selectedSuggestion]}><Text style={styles.suggestionText}>{`+ ${suggestion}`}</Text></Pressable>;
            })}
          </View>
        </PaperCard>
        <SectionHeading number="02" label="THỜI LƯỢNG & NHỊP HỌC" right={{kind: "note", text: "Chu kỳ 28 ngày"}} />
        <PaperCard>
          <ChoiceGroup
            control={form.control}
            name="durationMinutes"
            label="Thời lượng mỗi buổi"
            options={DURATIONS.map((value) => ({ value, label: `${value} phút` }))}
          />
          <Controller
            control={form.control}
            name="frequencyPer7Days"
            render={({ field, fieldState }) => <>
              <Stepper
                value={Number(field.value) || 0}
                min={0}
                max={3}
                label={`${Number(field.value) || 0} buổi/tuần`}
                hint={`${(Number(field.value) || 0) * 4} buổi / chu kỳ`}
                onChange={(value) => field.onChange(value === 0 ? "" : String(value))}
              />
              {fieldState.error ? <Text accessibilityRole="alert" style={styles.caption}>{fieldState.error.message}</Text> : null}
            </>}
          />
          <FormTextField
            control={form.control}
            name="cycleStartDate"
            label="Ngày bắt đầu chu kỳ"
            placeholder="dd/mm/yyyy"
            leadingIcon="event"
            hint={start ? `${weekdayLabel(start)}. ${startDateHint(today)}` : startDateHint(today)}
            keyboardType="numbers-and-punctuation"
          />
        </PaperCard>
        <SectionHeading number="03" label="NGÂN SÁCH TRẦN / BUỔI" />
        <PaperCard>
          {Number((values.budgetVndSession ?? "").replace(/\./g, "")) > 0 ? (
            <BudgetSlider
              value={Number((values.budgetVndSession ?? "").replace(/\./g, ""))}
              min={200000}
              max={600000}
              step={25000}
              onChange={(value) => form.setValue("budgetVndSession", formatThousands(value), { shouldDirty: true, shouldValidate: true })}
              unitLabel={`/ buổi ${values.durationMinutes || "…"}p`}
              ticks={[{ label: "200k" }, { label: "400k (Phổ biến)", emphasized: true }, { label: "600k" }]}
            />
          ) : null}
          <FormTextField
            control={form.control}
            name="budgetVndSession"
            label={budgetLabel(values.durationMinutes ?? "")}
            hint={
              values.durationMinutes
                ? `Chỉ gợi ý gia sư có giá một buổi ${values.durationMinutes} phút không vượt mức này. Đổi thời lượng thì ngân sách tính theo thời lượng mới.`
                : "Đổi thời lượng thì ngân sách tính theo thời lượng mới."
            }
            keyboardType="number-pad"
          />
        </PaperCard>
        <SectionHeading number="04" label="GIỜ CON RẢNH (GIỜ VN)" />
        <PaperCard>
          <Text style={styles.caption}>Giờ Việt Nam. Chỉ gợi ý gia sư rảnh trùng giờ này cho đủ cả chu kỳ.</Text>
          {stored.irregular ? (
            <Notice
              tone="warning"
              message="Lịch rảnh của con có ngày khác mẫu tuần. Lưu ở đây sẽ thay toàn bộ lịch bằng mẫu tuần dưới đây."
            />
          ) : null}
          <WeekAvailability compact value={week} onChange={setWeek} saved={stored.available} />
          {notEnough ? <Notice tone="warning" message={notEnough} /> : null}
        </PaperCard>
        <View style={styles.section}>
          <SectionHeader title="Giờ ưu tiên (không bắt buộc)" />
          <Text style={styles.caption}>Gia sư rảnh vào giờ ưu tiên được xếp trước. Không chọn cũng được.</Text>
        </View>
      </ScrollView>
      <StickyActionBar
        flat
        onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
        summary={{left: `${Number(values.frequencyPer7Days || 0) * 4} buổi · ${values.durationMinutes || "Chưa chọn"} phút · Trần ${values.budgetVndSession ? `${values.budgetVndSession} ₫/buổi` : "chưa nhập"}`, right: draftNow?.budgetVndSession && draftNow?.frequencyPer7Days ? `≤ ${formatThousands(draftNow.budgetVndSession * draftNow.frequencyPer7Days * 4)} ₫ / 28 ngày` : undefined}}
        secondary={{title: "Lưu nháp", busy, disabled: blocked, onPress: () => void submit(false)}}
        primary={{title: "Xem lại nhu cầu ›", disabled: busy || blocked || missingNow === null || missingNow.length > 0 || notEnough !== null, onPress: () => (base && !unsaved ? onReview(base.data.id) : void submit(true))}}
      >
        {stale || calendarStale ? null : (
          <>
            {otherErrors.map((message) => (
              <Notice key={message} tone="danger" message={message} />
            ))}
            {hasFieldErrors && save.state !== "unknown" ? (
              <Notice tone="danger" message="Vui lòng sửa các ô được đánh dấu rồi gửi lại." />
            ) : save.state === "confirmed" ? null : (
              <CommandStatus command={needCommand} confirmedMessage="" />
            )}
            {calendarFailed ? (
              // A need saved without its free time (Huy's order, 28/11/2026); copy approved by Đính on #265.
              <Notice tone="warning" message="Đã lưu nhu cầu, chưa lưu giờ rảnh của con." />
            ) : null}
            {saveCalendar.state === "confirmed" || saveCalendar.state === "idle" ? null : (
              <CommandStatus command={calendarCommand} confirmedMessage="" />
            )}
          </>
        )}
      </StickyActionBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  // v2 PH04 (Figma 88:205, #278): the fields grouped on paper cards.
  form: { gap: spacing.md, paddingBottom: spacing.xl * 4 },
  scope: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.infoSurface, padding: 8, borderRadius: 7 },
  scopeText: { ...typography.micro, color: colors.info, flexShrink: 1 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  suggestion: { borderWidth: 1, borderColor: colors.rule, backgroundColor: colors.field, borderRadius: 99, paddingVertical: 5, paddingHorizontal: 8 },
  selectedSuggestion: { backgroundColor: colors.accentSoft, borderColor: colors.primary },
  suggestionText: { ...typography.micro, color: colors.primary },
  startDate: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.field, borderWidth: 1, borderColor: colors.rule, borderRadius: 10, padding: spacing.sm },
  child: { gap: spacing.xs },
  section: { gap: spacing.sm },
  label: { ...typography.label, color: colors.text },
  childName: { ...typography.bodyStrong, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
});
