import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { call } from "@/shared/api/errors";

export const classProgressKey = (
  studentId: string,
  classId: string,
  from: string,
  to: string,
  asOf: string,
) => ["progress", studentId, classId, from, to, asOf] as const;

/** TX29 `getClassProgress`: factual attendance snapshot with explicit denominator `N`. */
export function useClassProgress({
  studentId,
  classId,
  from,
  to,
  asOf,
  enabled,
}: {
  studentId: string | undefined;
  classId: string;
  from: string;
  to: string;
  asOf: string;
  enabled: boolean;
}) {
  return useQuery({
    queryKey: classProgressKey(studentId ?? "", classId, from, to, asOf),
    enabled: enabled && studentId !== undefined,
    queryFn: () =>
      call(
        api.GET("/students/{studentId}/classes/{classId}/progress", {
          params: {
            path: { studentId: studentId!, classId },
            query: { from, to, asOf },
          },
        }),
      ),
  });
}
