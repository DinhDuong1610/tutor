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
}: {
  command: { state: CommandState; result: ActionResult<TData> | null; retry: () => void };
  otherErrors: readonly string[];
  locked: boolean;
  confirmedMessage: string;
}) {
  const router = useRouter();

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
      ) : (
        <CommandStatus command={command} confirmedMessage={confirmedMessage} />
      )}
    </>
  );
}
