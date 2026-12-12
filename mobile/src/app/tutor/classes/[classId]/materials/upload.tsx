// GS06 Tải học liệu của lớp. Thiết kế: docs/design/ui/screens/GS06.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { pickMaterialFile } from "@/features/materials/pickFile";
import { MaterialUploadScreen } from "@/features/materials/screens/MaterialUploadScreen";
import { usePendingMaterial } from "@/features/materials/uploadStore";

export default function TutorClassMaterialUploadRoute() {
  const router = useRouter();
  const pending = usePendingMaterial();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const initialFile = pending?.pending?.classId === classId ? pending.pending.file : null;

  const leave = () => {
    pending?.clearPending();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace({ pathname: "/tutor/classes/[classId]/materials", params: { classId } });
    }
  };

  return (
    <MaterialUploadScreen
      classId={classId}
      initialFile={initialFile}
      onBack={leave}
      onDone={leave}
      pickFile={pickMaterialFile}
    />
  );
}
