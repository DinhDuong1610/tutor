// GS06 Kho học liệu của lớp (tab Học liệu). Thiết kế: docs/design/ui/screens/GS06.md
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef } from "react";
import { materialsKey } from "@/features/materials/api";
import { pickMaterialFile } from "@/features/materials/pickFile";
import { ClassMaterialsScreen } from "@/features/materials/screens/ClassMaterialsScreen";
import { usePendingMaterial } from "@/features/materials/uploadStore";

export default function TutorClassMaterialsRoute() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pending = usePendingMaterial();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const firstFocus = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: materialsKey(classId) });
    }, [classId, queryClient]),
  );

  return (
    <ClassMaterialsScreen
      classId={classId}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor"))}
      onOverview={() => router.replace({ pathname: "/tutor/classes/[classId]", params: { classId } })}
      onStartUpload={(file) => {
        pending?.setPending({ classId, file });
        router.push({ pathname: "/tutor/classes/[classId]/materials/upload", params: { classId } });
      }}
      onOpenVersion={(materialVersionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/materials/[materialVersionId]",
          params: { classId, materialVersionId },
        })
      }
      pickFile={pickMaterialFile}
    />
  );
}
