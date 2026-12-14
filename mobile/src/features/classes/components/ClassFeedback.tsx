import { formatDate } from "@tutorbridge/shared";
import { useCurrentLessonLog } from "@/features/session-logs/api";
import { WashiNoteCard } from "@/shared/ui/WashiNoteCard";

/** Read only the current published log; never use a draft or cached data after a failed refresh. */
export function ClassFeedback({ sessionId, ordinal }: { sessionId: string; ordinal: number }) {
  const query = useCurrentLessonLog(sessionId, true);
  const log = query.isError ? undefined : query.data?.data;
  const published = log?.status === "PUBLISHED" && log.sessionId === sessionId ? log : undefined;
  return <WashiNoteCard
    title="Nhận xét của gia sư"
    quote={published?.professionalFeedback}
    meta={published?.publishedAt ? `${formatDate(published.publishedAt)} · Buổi ${ordinal}` : undefined}
    emptyMessage={query.isPending ? "Đang tải nhận xét…" : "Xem nhật ký từng buổi để đọc nhận xét gia sư đã công bố."}
  />;
}
