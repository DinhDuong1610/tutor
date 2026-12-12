import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useStudents } from "@/features/students/api";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { spacing } from "@/shared/ui/theme";
import { combine, useClass, useClassRevision, useSessions, useTutorName } from "../api";
import type { Class } from "../labels";
import type { Session } from "../weeks";
import { ClassChild } from "./ClassChild";

export type ClassScopeLoaded = {
  cls: Class;
  classEtag?: string;
  sessions: Session[];
  tutorName?: string;
  childLabel?: string;
  switcher: ReactNode;
  staleNotice: ReactNode;
  refetchAll: () => Promise<boolean>;
};

type Props = {
  title: string;
  classId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  onOtherChild?: () => void;
  onManageStudents?: () => void;
  /** True for commands that send If-Match against the class aggregate revision (`endClass`, goals). */
  withClassEtag?: boolean;
  /** Set true when the child screen owns its own ScrollView + StickyActionBar layout. */
  customLayout?: boolean;
  children: (loaded: ClassScopeLoaded) => ReactNode;
};

/**
 * Shared loader for class sub-screens (`CL03`, `CL01` goals/endClass). Keeps `PARENT` and `TUTOR`
 * separated so a tutor never reads `listStudents` or `getTutorPublic`, and renders `ClassChild`
 * (`StudentSwitcher`) consistently on the parent side.
 */
export function ClassScreenScope(props: Props) {
  return props.role === "PARENT" ? <ParentScope {...props} /> : <TutorScope {...props} />;
}

function ParentScope({
  title,
  classId,
  onBack,
  onOtherChild,
  onManageStudents,
  withClassEtag = false,
  customLayout = false,
  children,
}: Props) {
  const plainClass = useClass(classId);
  const revisionClass = useClassRevision(classId);
  const clsQuery = withClassEtag ? revisionClass : plainClass;
  const clsData = withClassEtag ? revisionClass.data?.data : plainClass.data;
  const classEtag = withClassEtag ? revisionClass.data?.etag : undefined;

  const sessions = useSessions(classId);
  const students = useStudents();
  const tutorName = useTutorName(clsData?.tutorId).data;
  const allStudents = students.data?.pages.flatMap((page) => page.items);

  const combinedData =
    clsData && sessions.data && allStudents
      ? { cls: clsData, classEtag, sessions: sessions.data, students: allStudents }
      : undefined;

  const refetchAll = async () => {
    const [cRes, sRes, stRes] = await Promise.all([clsQuery.refetch(), sessions.refetch(), students.refetch()]);
    return !cRes.isError && !sRes.isError && !stRes.isError;
  };

  return (
    <QueryScreen title={title} onBack={onBack} query={combine([clsQuery, sessions, students], combinedData)} placesStaleNotice>
      {(loaded, staleNotice) => {
        const child = loaded.students.find((s) => s.id === loaded.cls.studentId);
        const switcher = child ? (
          <ClassChild
            students={loaded.students}
            childId={child.id}
            onOtherChild={onOtherChild}
            onManageStudents={onManageStudents}
          />
        ) : null;
        const body = children({
          cls: loaded.cls,
          classEtag: loaded.classEtag,
          sessions: loaded.sessions,
          tutorName,
          childLabel: child ? `${child.displayName}, lớp ${child.grade}` : loaded.cls.studentDisplayName,
          switcher,
          staleNotice,
          refetchAll,
        });
        if (customLayout) {
          return <View style={styles.edgeToEdge}>{body}</View>;
        }
        return (
          <ScrollView style={styles.edgeToEdge} contentContainerStyle={styles.content}>
            {switcher}
            <View style={styles.padded}>
              {staleNotice}
              {body}
            </View>
          </ScrollView>
        );
      }}
    </QueryScreen>
  );
}

function TutorScope({
  title,
  classId,
  onBack,
  withClassEtag = false,
  customLayout = false,
  children,
}: Props) {
  const plainClass = useClass(classId);
  const revisionClass = useClassRevision(classId);
  const clsQuery = withClassEtag ? revisionClass : plainClass;
  const clsData = withClassEtag ? revisionClass.data?.data : plainClass.data;
  const classEtag = withClassEtag ? revisionClass.data?.etag : undefined;

  const sessions = useSessions(classId);
  const combinedData = clsData && sessions.data ? { cls: clsData, classEtag, sessions: sessions.data } : undefined;

  const refetchAll = async () => {
    const [cRes, sRes] = await Promise.all([clsQuery.refetch(), sessions.refetch()]);
    return !cRes.isError && !sRes.isError;
  };

  return (
    <QueryScreen title={title} onBack={onBack} query={combine([clsQuery, sessions], combinedData)} placesStaleNotice>
      {(loaded, staleNotice) => {
        const body = children({
          cls: loaded.cls,
          classEtag: loaded.classEtag,
          sessions: loaded.sessions,
          childLabel: loaded.cls.studentDisplayName,
          switcher: null,
          staleNotice,
          refetchAll,
        });
        if (customLayout) {
          return <View style={styles.edgeToEdge}>{body}</View>;
        }
        return (
          <ScrollView style={styles.edgeToEdge} contentContainerStyle={styles.content}>
            <View style={styles.padded}>
              {staleNotice}
              {body}
            </View>
          </ScrollView>
        );
      }}
    </QueryScreen>
  );
}

const styles = StyleSheet.create({
  edgeToEdge: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  padded: { paddingHorizontal: spacing.md, gap: spacing.md },
});
