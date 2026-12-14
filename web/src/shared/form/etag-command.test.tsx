// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommandFeedback, DEFAULT_CONFLICT_MESSAGES, STALE_REVISION_MESSAGE } from "./etag-command";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockReset();
});

describe("CommandFeedback (409/412 conflict handling)", () => {
  it("shows stale revision notice with reload action when locked by 412", async () => {
    render(
      <CommandFeedback
        command={{
          state: "failed",
          result: { state: "failed", title: "Bản cũ.", fields: {}, kind: "stale", code: "VERSION_CONFLICT" },
          retry: vi.fn(),
        }}
        otherErrors={[]}
        locked={true}
        confirmedMessage="Đã lưu."
      />,
    );

    expect(screen.getByText(STALE_REVISION_MESSAGE)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Tải lại" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("maps generic or English 409 conflict codes to Vietnamese business copy and offers reload", async () => {
    render(
      <CommandFeedback
        command={{
          state: "failed",
          result: {
            state: "failed",
            title: "Yêu cầu không được chấp nhận.",
            fields: {},
            kind: "conflict",
            code: "ACCOUNT_STATE_CONFLICT",
          },
          retry: vi.fn(),
        }}
        otherErrors={[]}
        locked={false}
        confirmedMessage=""
      />,
    );

    expect(screen.getByText(DEFAULT_CONFLICT_MESSAGES.ACCOUNT_STATE_CONFLICT)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Tải lại" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("preserves explicit Vietnamese 409 messages while still offering reload for state conflicts", () => {
    render(
      <CommandFeedback
        command={{
          state: "failed",
          result: {
            state: "failed",
            title: "Giữ tối thiểu này đã được giải phóng trước đó.",
            fields: {},
            kind: "conflict",
            code: "PRIVACY_HOLD_ALREADY_RELEASED",
          },
          retry: vi.fn(),
        }}
        otherErrors={[]}
        locked={false}
        confirmedMessage=""
      />,
    );

    expect(screen.getByText("Giữ tối thiểu này đã được giải phóng trước đó.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
  });

  it("omits reload button for PRIVACY_HOLD_EMPTY 409 validation conflict", () => {
    render(
      <CommandFeedback
        command={{
          state: "failed",
          result: {
            state: "failed",
            title: "Conflict",
            fields: {},
            kind: "conflict",
            code: "PRIVACY_HOLD_EMPTY",
          },
          retry: vi.fn(),
        }}
        otherErrors={[]}
        locked={false}
        confirmedMessage=""
      />,
    );

    expect(screen.getByText(DEFAULT_CONFLICT_MESSAGES.PRIVACY_HOLD_EMPTY)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tải lại" })).toBeNull();
  });

  it("prefers caller-provided conflictMessages overrides when given", () => {
    render(
      <CommandFeedback
        command={{
          state: "failed",
          result: {
            state: "failed",
            title: "Conflict",
            fields: {},
            kind: "conflict",
            code: "SUPPORT_STATE_CONFLICT",
          },
          retry: vi.fn(),
        }}
        otherErrors={[]}
        locked={false}
        confirmedMessage=""
        conflictMessages={{
          SUPPORT_STATE_CONFLICT: "Vụ việc đã đóng từ tab khác.",
        }}
      />,
    );

    expect(screen.getByText("Vụ việc đã đóng từ tab khác.")).toBeTruthy();
  });
});
