// COM04 Quyền dữ liệu và yêu cầu xóa (UC16; FR-42, FR-37; AC-UC16-01–03; BR08, INV-04, INV-42–43, INV-61–62).
// Thiết kế: docs/design/ui/screens/COM04.md
import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import { useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { combine, useAllClasses } from "@/features/classes/api";
import { CLASS_LABELS, type Class } from "@/features/classes/labels";
import {
  groupMaterialGrants,
  MATERIAL_STATE_LABELS,
  materialSubtitle,
  type Grant,
  type MaterialVersion,
} from "@/features/materials/labels";
import { useStudents, type Student } from "@/features/students/api";
import { FormTextField } from "@/shared/form/FormTextField";
import { useServerErrors } from "@/shared/form/serverErrors";
import { useSession } from "@/shared/session/SessionProvider";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { TopAppBar } from "@/shared/ui/TopAppBar";
import { colors, minTouchSize, spacing, typography } from "@/shared/ui/theme";
import {
  useCreatePrivacyRequest,
  usePrivacyRequests,
  useTutorMaterialsAndGrants,
} from "../api";
import {
  countPurgedStores,
  PRIVACY_SCOPE_LABELS,
  PRIVACY_STATE_LABELS,
  type PrivacyRequest,
  type PrivacyRequestScope,
} from "../labels";
import { privacyReauthSchema, type PrivacyReauthForm } from "../schemas";

type Props = {
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  /** Opens COM04 request tracking detail (`/privacy/[requestId]`). */
  onOpenRequest?: (requestId: string) => void;
  /** Tutor only: shortcut to GS07 material detail / grant screen for quick revocation. */
  onOpenMaterial?: (classId: string, materialVersionId: string) => void;
};

type DeletionTarget = {
  scope: PrivacyRequestScope;
  subjectId: string;
  subjectLabel: string;
  activeClassesCount: number;
};

function isActiveClassState(state: Class["state"]): boolean {
  return state === "WAITING" || state === "ACTIVE";
}

export function PrivacyScreen(props: Props) {
  return props.role === "PARENT" ? <ParentPrivacy {...props} /> : <TutorPrivacy {...props} />;
}

function ParentPrivacy({ onBack, onOpenRequest }: Props) {
  const session = useSession();
  const accountId = session.status === "signedIn" ? session.session.accountId : "";
  const studentsQuery = useStudents();
  const classesQuery = useAllClasses(null);
  const requestsQuery = usePrivacyRequests();
  const [target, setTarget] = useState<DeletionTarget | null>(null);

  const students = studentsQuery.data?.pages.flatMap((page) => page.items);
  const requests = requestsQuery.data?.pages.flatMap((page) => page.items);
  const combinedData =
    students && classesQuery.data && requests
      ? { students, classes: classesQuery.data.items.map((item) => item.class), requests }
      : undefined;

  return (
    <QueryScreen
      title="Quyền dữ liệu và yêu cầu xóa"
      onBack={onBack}
      query={combine([studentsQuery, classesQuery, requestsQuery], combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => {
        const totalActiveClasses = loaded.classes.filter((c) => isActiveClassState(c.state)).length;
        return (
          <PrivacyBody
            staleNotice={staleNotice}
            refreshing={requestsQuery.isRefetching}
            onRefresh={() => {
              void studentsQuery.refetch();
              void classesQuery.refetch();
              void requestsQuery.refetch();
            }}
            requests={loaded.requests}
            hasNextPage={Boolean(requestsQuery.hasNextPage)}
            isFetchingNextPage={requestsQuery.isFetchingNextPage}
            onFetchNextPage={() => void requestsQuery.fetchNextPage()}
            onOpenRequest={onOpenRequest}
            target={target}
            onCloseTarget={() => setTarget(null)}
          >
            <ParentDataSection
              students={loaded.students}
              classes={loaded.classes}
              accountId={accountId}
              totalActiveClasses={totalActiveClasses}
              onSelectTarget={setTarget}
            />
          </PrivacyBody>
        );
      }}
    </QueryScreen>
  );
}

function TutorPrivacy({ onBack, onOpenRequest, onOpenMaterial }: Props) {
  const session = useSession();
  const accountId = session.status === "signedIn" ? session.session.accountId : "";
  const classesQuery = useAllClasses(null);
  const classes = classesQuery.data?.items.map((item) => item.class) ?? [];
  const classIds = classes.map((c) => c.id);
  const materialsAndGrants = useTutorMaterialsAndGrants(classIds, classesQuery.data !== undefined);
  const requestsQuery = usePrivacyRequests();
  const [target, setTarget] = useState<DeletionTarget | null>(null);

  const requests = requestsQuery.data?.pages.flatMap((page) => page.items);
  const ready = classesQuery.data !== undefined && !materialsAndGrants.isPending && requests !== undefined;
  const combinedData = ready
    ? {
        classes,
        materialsByClass: materialsAndGrants.materialsByClass,
        grantsByVersion: materialsAndGrants.grantsByVersion,
        requests: requests!,
      }
    : undefined;

  return (
    <QueryScreen
      title="Quyền dữ liệu và yêu cầu xóa"
      onBack={onBack}
      query={combine([classesQuery, materialsAndGrants, requestsQuery], combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => {
        const totalActiveClasses = loaded.classes.filter((c) => isActiveClassState(c.state)).length;
        return (
          <PrivacyBody
            staleNotice={staleNotice}
            refreshing={requestsQuery.isRefetching}
            onRefresh={() => {
              void classesQuery.refetch();
              materialsAndGrants.refetch();
              void requestsQuery.refetch();
            }}
            requests={loaded.requests}
            hasNextPage={Boolean(requestsQuery.hasNextPage)}
            isFetchingNextPage={requestsQuery.isFetchingNextPage}
            onFetchNextPage={() => void requestsQuery.fetchNextPage()}
            onOpenRequest={onOpenRequest}
            target={target}
            onCloseTarget={() => setTarget(null)}
          >
            <TutorDataSection
              classes={loaded.classes}
              materialsByClass={loaded.materialsByClass}
              grantsByVersion={loaded.grantsByVersion}
              accountId={accountId}
              totalActiveClasses={totalActiveClasses}
              onOpenMaterial={onOpenMaterial}
              onSelectTarget={setTarget}
            />
          </PrivacyBody>
        );
      }}
    </QueryScreen>
  );
}

function PrivacyBody({
  staleNotice,
  refreshing,
  onRefresh,
  requests,
  hasNextPage,
  isFetchingNextPage,
  onFetchNextPage,
  onOpenRequest,
  target,
  onCloseTarget,
  children,
}: {
  staleNotice: ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
  requests: readonly PrivacyRequest[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onFetchNextPage: () => void;
  onOpenRequest?: (requestId: string) => void;
  target: DeletionTarget | null;
  onCloseTarget: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {staleNotice}
        <Notice
          tone="info"
          message="Yêu cầu xóa hợp lệ chặn quyền truy cập ngay lập tức và xóa dữ liệu trên các kho máy chủ trong tối đa 7 ngày. Bản học liệu hoặc tệp đã tải về thiết bị bên ngoài trước đó không thể xóa cưỡng chế từ máy chủ."
        />

        <SectionHeader title="Dữ liệu và quyền của bạn" />
        {children}

        <SectionHeader title="Yêu cầu xóa đã gửi" />
        {requests.length === 0 ? (
          <Notice tone="info" message="Bạn chưa gửi yêu cầu xóa dữ liệu nào." />
        ) : (
          <View style={styles.list}>
            {requests.map((req) => (
              <PrivacyRequestCard
                key={req.id}
                request={req}
                onPress={() => onOpenRequest?.(req.id)}
              />
            ))}
            {hasNextPage ? (
              <Button
                variant="secondary"
                title="Xem thêm"
                busy={isFetchingNextPage}
                onPress={onFetchNextPage}
              />
            ) : null}
          </View>
        )}
      </ScrollView>

      {target ? (
        <DeletionRequestModal
          target={target}
          onClose={onCloseTarget}
          onCreated={(requestId) => {
            onCloseTarget();
            onOpenRequest?.(requestId);
          }}
        />
      ) : null}
    </>
  );
}

function ParentDataSection({
  students,
  classes,
  accountId,
  totalActiveClasses,
  onSelectTarget,
}: {
  students: readonly Student[];
  classes: readonly Class[];
  accountId: string;
  totalActiveClasses: number;
  onSelectTarget: (target: DeletionTarget) => void;
}) {
  return (
    <View style={styles.list}>
      {students.length === 0 ? (
        <Notice tone="info" message="Chưa có hồ sơ con nào." />
      ) : (
        students.map((student) => {
          const activeClassesCount = classes.filter(
            (c) => c.studentId === student.id && isActiveClassState(c.state),
          ).length;
          return (
            <PaperCard key={student.id} style={styles.card}>
              <Text style={styles.cardTitle}>{`${student.displayName}, lớp ${student.grade}`}</Text>
              <Text style={styles.meta}>
                {activeClassesCount > 0
                  ? `Có ${activeClassesCount} lớp đang hoạt động`
                  : "Chưa có lớp đang hoạt động"}
              </Text>
              <Button
                variant="secondary"
                size="sm"
                style={{ alignSelf: "flex-start" }}
                title="Yêu cầu xóa hồ sơ con ›"
                onPress={() =>
                  onSelectTarget({
                    scope: "STUDENT",
                    subjectId: student.id,
                    subjectLabel: `Hồ sơ ${student.displayName}`,
                    activeClassesCount,
                  })
                }
              />
            </PaperCard>
          );
        })
      )}

      <AccountDeletionCard
        roleLabel="Tài khoản phụ huynh"
        activeClassesCount={totalActiveClasses}
        disabled={accountId.length === 0}
        onPress={() =>
          onSelectTarget({
            scope: "ACCOUNT",
            subjectId: accountId,
            subjectLabel: "Tài khoản của bạn",
            activeClassesCount: totalActiveClasses,
          })
        }
      />
    </View>
  );
}

function TutorDataSection({
  classes,
  materialsByClass,
  grantsByVersion,
  accountId,
  totalActiveClasses,
  onOpenMaterial,
  onSelectTarget,
}: {
  classes: readonly Class[];
  materialsByClass: ReadonlyMap<string, MaterialVersion[]>;
  grantsByVersion: ReadonlyMap<string, Grant[]>;
  accountId: string;
  totalActiveClasses: number;
  onOpenMaterial?: (classId: string, materialVersionId: string) => void;
  onSelectTarget: (target: DeletionTarget) => void;
}) {
  const materialEntries: { cls: Class; version: MaterialVersion }[] = [];
  for (const cls of classes) {
    const versions = materialsByClass.get(cls.id) ?? [];
    for (const version of versions) {
      if (version.state !== "DELETED") {
        materialEntries.push({ cls, version });
      }
    }
  }

  return (
    <View style={styles.list}>
      {materialEntries.length === 0 ? (
        <Notice tone="info" message="Bạn chưa có học liệu nào trong các lớp phụ trách." />
      ) : (
        materialEntries.map(({ cls, version }) => {
          const badge = MATERIAL_STATE_LABELS[version.state];
          const grants = grantsByVersion.get(version.id);
          const grantSummaries =
            version.state === "READY" && grants
              ? groupMaterialGrants(grants, { includeOwnerFallback: true })
              : [];

          return (
            <PaperCard key={version.id} style={styles.card}>
              <View style={styles.topRow}>
                <Text style={styles.cardTitle}>{version.title}</Text>
                <StatusLabel {...badge} />
              </View>
              <Text style={styles.meta}>
                {`Lớp Toán 8 · ${cls.studentDisplayName} (${CLASS_LABELS[cls.state].label}) · ${materialSubtitle(version)}`}
              </Text>
              {grantSummaries.length > 0 ? (
                <View style={styles.grantsBlock}>
                  <Text style={styles.grantsTitle}>Quyền đang cấp:</Text>
                  {grantSummaries.map((g) => (
                    <Text key={g.key} style={styles.grantLine}>
                      {`• ${g.title}: ${g.detail}`}
                    </Text>
                  ))}
                </View>
              ) : null}
              <View style={styles.cardActions}>
                {onOpenMaterial ? (
                  <Button
                    variant="secondary"
                    title="Mở học liệu ›"
                    onPress={() => onOpenMaterial(cls.id, version.id)}
                  />
                ) : null}
                <Button
                  variant="secondary"
                  size="sm"
                  style={{ alignSelf: "flex-start" }}
                  title="Yêu cầu xóa học liệu ›"
                  onPress={() =>
                    onSelectTarget({
                      scope: "MATERIAL_VERSION",
                      subjectId: version.id,
                      subjectLabel: version.title,
                      activeClassesCount: 0,
                    })
                  }
                />
              </View>
            </PaperCard>
          );
        })
      )}

      <AccountDeletionCard
        roleLabel="Tài khoản gia sư"
        activeClassesCount={totalActiveClasses}
        disabled={accountId.length === 0}
        onPress={() =>
          onSelectTarget({
            scope: "ACCOUNT",
            subjectId: accountId,
            subjectLabel: "Tài khoản của bạn",
            activeClassesCount: totalActiveClasses,
          })
        }
      />
    </View>
  );
}

function AccountDeletionCard({
  roleLabel,
  activeClassesCount,
  disabled,
  onPress,
}: {
  roleLabel: string;
  activeClassesCount: number;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <PaperCard style={styles.card}>
      <Text style={styles.cardTitle}>{roleLabel}</Text>
      <Text style={styles.meta}>
        {activeClassesCount > 0
          ? `Tài khoản đang có ${activeClassesCount} lớp học hoạt động.`
          : "Không có lớp học nào đang hoạt động."}
      </Text>
      <Button
        variant="secondary"
        size="sm"
        style={{ alignSelf: "flex-start" }}
        title="Yêu cầu xóa tài khoản của tôi ›"
        disabled={disabled}
        onPress={onPress}
      />
    </PaperCard>
  );
}

function PrivacyRequestCard({
  request,
  onPress,
}: {
  request: PrivacyRequest;
  onPress: () => void;
}) {
  const status = PRIVACY_STATE_LABELS[request.state];
  const purged = countPurgedStores(request.stores);
  return (
    <PaperCard style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.code}>Yêu cầu xóa dữ liệu</Text>
        <StatusLabel {...status} />
      </View>
      <Text style={styles.cardTitle}>{PRIVACY_SCOPE_LABELS[request.scope]}</Text>
      <Text style={styles.meta}>{`Gửi lúc: ${formatDateTime(request.requestedAt)}`}</Text>
      <Text style={styles.meta}>{`Hạn kho hoạt động: ${formatDateTime(request.activeDueAt)}`}</Text>
      <Text style={styles.meta}>{`Tiến độ kho: ${purged}/${request.stores.length} kho đã xóa`}</Text>
      <Button variant="secondary" title="Theo dõi chi tiết ›" onPress={onPress} />
    </PaperCard>
  );
}

function DeletionRequestModal({
  target,
  onClose,
  onCreated,
}: {
  target: DeletionTarget;
  onClose: () => void;
  onCreated: (requestId: string) => void;
}) {
  const form = useForm<PrivacyReauthForm>({
    resolver: zodResolver(privacyReauthSchema),
    defaultValues: { password: "" },
  });
  const createRequest = useCreatePrivacyRequest();
  const unmatchedErrors = useServerErrors(createRequest.error, form.setError, ["password"]);
  const [revealed, setRevealed] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState<string | null>(null);

  const confirmedId = createRequest.state === "confirmed" ? createRequest.result?.id : undefined;
  useEffect(() => {
    if (confirmedId) {
      onCreated(confirmedId);
    }
  }, [confirmedId, onCreated]);

  const busy = createRequest.state === "sending";
  const unknown = createRequest.state === "unknown";

  return (
    <Modal visible transparent={false} animationType="slide" onRequestClose={busy ? undefined : onClose}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.flex}
        >
          <View style={styles.modalHeader}>
            <TopAppBar title="Xác nhận yêu cầu xóa" onBack={busy ? undefined : onClose} />
          </View>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <PaperCard style={styles.card}>
              <Text style={styles.meta}>{`Phạm vi: ${PRIVACY_SCOPE_LABELS[target.scope]}`}</Text>
              <Text style={styles.cardTitle}>{target.subjectLabel}</Text>
            </PaperCard>

            <Notice
              tone="warning"
              message="Yêu cầu xóa hợp lệ chặn mọi quyền truy cập mới ngay khi gửi."
            />

            {target.scope === "MATERIAL_VERSION" ? (
              <Notice
                tone="warning"
                message="Mọi bản soạn đã công bố có dùng nguồn này sẽ bị tạm ẩn ngay với phụ huynh cho tới khi gia sư bỏ nguồn và công bố lại. Bản đã tải về thiết bị bên ngoài trước khi thu hồi hoặc xóa không thể bị máy chủ xóa cưỡng chế."
              />
            ) : null}

            {target.scope === "ACCOUNT" && target.activeClassesCount > 0 ? (
              <Notice
                tone="warning"
                message={`Tài khoản đang có ${target.activeClassesCount} lớp học hoạt động. Khi xác nhận xóa tài khoản, hệ thống sẽ kết thúc các lớp này, hủy lịch tương lai và thông báo cho phía còn lại.`}
              />
            ) : null}

            {target.scope === "STUDENT" && target.activeClassesCount > 0 ? (
              <Notice
                tone="warning"
                message={`Học sinh đang có ${target.activeClassesCount} lớp học hoạt động. Khi xác nhận xóa hồ sơ, hệ thống sẽ kết thúc các lớp liên quan, hủy lịch tương lai và thông báo cho gia sư.`}
              />
            ) : null}

            <PaperCard style={styles.card}>
              <FormTextField
                control={form.control}
                name="password"
                label="Mật khẩu hiện tại để xác thực lại"
                hint="Bắt buộc nhập lại mật khẩu trước khi gửi yêu cầu xóa dữ liệu."
                secureTextEntry={!revealed}
                autoCapitalize="none"
                autoComplete="current-password"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  revealed
                    ? "Ẩn mật khẩu hiện tại để xác thực lại"
                    : "Hiện mật khẩu hiện tại để xác thực lại"
                }
                onPress={() => setRevealed((prev) => !prev)}
                style={styles.revealBtn}
              >
                <Text style={styles.revealText}>
                  {revealed ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                </Text>
              </Pressable>
            </PaperCard>
          </ScrollView>

          <StickyActionBar>
            {unmatchedErrors.map((msg) => (
              <Notice key={msg} tone="danger" message={msg} />
            ))}
            <CommandStatus
              command={createRequest}
              confirmedMessage="Đã ghi nhận yêu cầu xóa dữ liệu."
            />
            <Button
              title="Xác nhận yêu cầu xóa"
              busy={busy}
              disabled={busy || unknown}
              onPress={form.handleSubmit((values) => {
                setConfirmPassword(values.password);
              })}
            />
          </StickyActionBar>

          <ConfirmSheet
            visible={confirmPassword !== null}
            title="Xác nhận gửi yêu cầu xóa?"
            message={`Hệ thống sẽ chặn quyền truy cập ngay lập tức đối với ${target.subjectLabel} và tạo tác vụ xóa trên các kho máy chủ (hạn hoàn tất tối đa 7 ngày).`}
            confirmTitle="Gửi yêu cầu xóa"
            busy={busy}
            confirmDisabled={unknown}
            onConfirm={() => {
              if (confirmPassword === null) return;
              const password = confirmPassword;
              setConfirmPassword(null);
              void createRequest.submit({
                scope: target.scope,
                subjectId: target.subjectId,
                password,
              });
            }}
            onCancel={() => setConfirmPassword(null)}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  list: { gap: spacing.sm },
  card: { gap: spacing.xs },
  topRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.xs,
  },
  code: { ...typography.label, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  cardTitle: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  meta: { ...typography.caption, color: colors.textMuted },
  grantsBlock: { gap: 2, paddingTop: spacing.xs },
  grantsTitle: { ...typography.label, color: colors.text },
  grantLine: { ...typography.caption, color: colors.text },
  cardActions: { gap: spacing.xs, paddingTop: spacing.xs },
  modalHeader: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  modalContent: { gap: spacing.md, padding: spacing.md, paddingBottom: spacing.lg },
  revealBtn: { minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center", alignSelf: "flex-start" },
  revealText: { ...typography.label, color: colors.primary },
});
