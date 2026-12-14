"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ActionResult } from "@/shared/api/result";
import type { CommandState } from "@/shared/form/use-server-command";
import { Button } from "@/shared/ui/button";
import { CommandStatus } from "@/shared/ui/command-status";
import { Notice } from "@/shared/ui/notice";

export const STALE_REVISION_MESSAGE =
  "Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại.";

const GENERIC_CONFLICT_TITLES = new Set(["", "Yêu cầu không được chấp nhận.", "Conflict", "409 Conflict"]);

export const DEFAULT_CONFLICT_MESSAGES: Record<string, string> = {
  IDEMPOTENCY_KEY_REUSED:
    "Yêu cầu vừa gửi trùng khóa thao tác nhưng nội dung khác trước. Tải lại hoặc kiểm tra lại dữ liệu trước khi gửi.",
  ACCOUNT_STATE_CONFLICT:
    "Trạng thái tài khoản đã thay đổi từ lúc bạn mở. Tải lại để xem trạng thái hiện tại.",
  SUPPORT_STATE_CONFLICT:
    "Trạng thái vụ việc đã thay đổi từ lúc bạn mở. Tải lại để xem trạng thái hiện tại.",
  SUPPORT_GRANT_STATE_CONFLICT:
    "Trạng thái yêu cầu hoặc quyền truy cập tạm đã thay đổi từ lúc bạn mở. Tải lại để xem trạng thái hiện tại.",
  PRIVACY_HOLD_EMPTY:
    "Hồ sơ cần có ít nhất một lý do và phạm vi giữ tối thiểu hợp lệ để áp dụng.",
  PRIVACY_HOLD_STATE_CONFLICT:
    "Trạng thái yêu cầu xóa hoặc giữ tối thiểu đã thay đổi từ lúc bạn mở. Tải lại để xem trạng thái hiện tại.",
  PRIVACY_HOLD_ALREADY_RELEASED:
    "Giữ tối thiểu này đã được giải phóng trước đó. Tải lại để cập nhật danh sách.",
  PRIVACY_RETRY_STATE_CONFLICT:
    "Trạng thái xử lý các kho dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem trạng thái mới nhất.",
  VERIFICATION_SUPERSEDED:
    "Hồ sơ đã có phiên bản mới trong lúc bạn xem. Tải lại để xử lý đúng phiên bản hiện tại.",
};

const NON_RELOAD_CONFLICT_CODES = new Set(["PRIVACY_HOLD_EMPTY"]);

function resolveConflictNotice(
  failed: Extract<ActionResult<unknown>, { state: "failed" }>,
  conflictMessages?: Record<string, string>,
): { message: string; canReload: boolean } {
  const code = failed.code;
  const custom = code ? conflictMessages?.[code] : undefined;
  const rawTitle = failed.title.trim();
  const isGenericOrAscii =
    GENERIC_CONFLICT_TITLES.has(rawTitle) || /^[A-Za-z0-9 _.:-]+$/.test(rawTitle);

  const message =
    custom ??
    (isGenericOrAscii
      ? (code ? DEFAULT_CONFLICT_MESSAGES[code] : undefined) ??
        "Trạng thái dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới trước khi thao tác lại."
      : failed.title);

  return {
    message,
    canReload: !code || !NON_RELOAD_CONFLICT_CODES.has(code),
  };
}

/**
 * Tracks whether a write with If-Match failed due to a stale revision (412) against the current ETag.
 * Keeps the form locked while the same ETag remains on screen; reloading brings a fresh ETag.
 */
export function useEtagLock<TData>(
  etag: string | null,
  command: { state: CommandState; result: ActionResult<TData> | null },
) {
  const [sentEtag, setSentEtag] = useState<string | null>(null);
  const failed = command.state === "failed" && command.result?.state === "failed" ? command.result : null;
  const stale = failed?.kind === "stale" || failed?.code === "VERSION_CONFLICT";
  const locked = Boolean(etag && stale && sentEtag === etag);

  return {
    locked,
    busy: command.state === "sending" || command.state === "unknown" || locked,
    markSubmitted: (submittedEtag: string) => setSentEtag(submittedEtag),
  };
}

/** Triggers router.refresh() once per confirmed command result without mutating during render. */
export function useRefreshOnConfirm<TData>(
  result: ActionResult<TData> | null,
  onConfirmed?: (data: TData) => void,
) {
  const router = useRouter();
  const lastConfirmed = useRef<ActionResult<TData> | null>(null);

  useEffect(() => {
    if (result?.state === "confirmed" && lastConfirmed.current !== result) {
      lastConfirmed.current = result;
      onConfirmed?.(result.data);
      router.refresh();
    }
  }, [result, onConfirmed, router]);
}

export function CommandFeedback<TData>({
  command,
  otherErrors,
  locked,
  confirmedMessage,
  conflictMessages,
}: {
  command: { state: CommandState; result: ActionResult<TData> | null; retry: () => void };
  otherErrors: readonly string[];
  locked: boolean;
  confirmedMessage: string;
  conflictMessages?: Record<string, string>;
}) {
  const router = useRouter();
  const failed = command.state === "failed" && command.result?.state === "failed" ? command.result : null;
  const conflictNotice =
    !locked && failed?.kind === "conflict" && Object.keys(failed.fields).length === 0
      ? resolveConflictNotice(failed, conflictMessages)
      : null;

  return (
    <>
      {otherErrors.map((message) => (
        <Notice key={message} tone="danger" message={message} />
      ))}
      {locked ? (
        <Notice
          tone="warning"
          message={STALE_REVISION_MESSAGE}
          action={
            <Button type="button" variant="outline" className="self-start" onClick={() => router.refresh()}>
              Tải lại
            </Button>
          }
        />
      ) : conflictNotice ? (
        <Notice
          tone="warning"
          message={conflictNotice.message}
          action={
            conflictNotice.canReload ? (
              <Button type="button" variant="outline" className="self-start" onClick={() => router.refresh()}>
                Tải lại
              </Button>
            ) : undefined
          }
        />
      ) : (
        <CommandStatus command={command} confirmedMessage={confirmedMessage} />
      )}
    </>
  );
}
