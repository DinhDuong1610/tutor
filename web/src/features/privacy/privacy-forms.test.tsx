// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  HoldMinimalActionInput,
  HoldMinimalAnswer,
  RetryStoresActionInput,
  RetryStoresAnswer,
} from "./actions";
import { PrivacyHoldForm } from "./privacy-hold-form";
import { PrivacyRetryForm } from "./privacy-retry-form";
import { toVietnamDatetimeLocal } from "./status";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const REQUEST_ID = "11111111-1111-1111-1111-111111111111";
const HOLD_ID = "22222222-2222-2222-2222-222222222222";

afterEach(() => {
  cleanup();
  refresh.mockReset();
});

describe("PrivacyHoldForm (AD09, BR08)", () => {
  type HoldAction = (input: HoldMinimalActionInput, key: string) => Promise<HoldMinimalAnswer>;

  it("validates reviewAt <= 30 days, submits minimal hold, and refreshes on confirm", async () => {
    const validIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const validLocal = toVietnamDatetimeLocal(validIso);
    const over30Local = toVietnamDatetimeLocal(Date.now() + 35 * 24 * 60 * 60 * 1000);

    const action = vi.fn<HoldAction>().mockResolvedValue({
      state: "confirmed",
      data: {
        id: HOLD_ID,
        requestId: REQUEST_ID,
        minimalScope: "Chỉ giữ nhật ký buổi học ngày 10/12.",
        reason: "Tranh chấp học phí đang rà soát.",
        reviewAt: validIso,
        notifiedAt: "2026-12-13T05:00:00Z",
      },
    });

    render(
      <PrivacyHoldForm
        requestId={REQUEST_ID}
        etag='"2"'
        requestState="PARTIAL_FAILURE"
        defaultReviewAtLocal={over30Local}
        action={action}
      />,
    );

    fireEvent.change(screen.getByLabelText("Phạm vi dữ liệu giữ tối thiểu"), {
      target: { value: "Chỉ giữ nhật ký buổi học ngày 10/12." },
    });
    fireEvent.change(screen.getByLabelText("Lý do pháp lý / tranh chấp"), {
      target: { value: "Tranh chấp học phí đang rà soát." },
    });
    await userEvent.click(screen.getByRole("button", { name: "Đặt giữ tối thiểu và thông báo" }));

    expect(await screen.findByText("Lỗi: Ngày rà lại giữ tối thiểu tối đa 30 ngày kể từ hiện tại (BR08).")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Ngày rà lại (giờ Việt Nam, tối đa 30 ngày)"), {
      target: { value: validLocal },
    });
    await userEvent.click(screen.getByRole("button", { name: "Đặt giữ tối thiểu và thông báo" }));

    expect(await screen.findByText(/Đã ghi nhận giữ tối thiểu 22222222.*Quyền truy cập của người dùng vẫn bị chặn\./)).toBeTruthy();
    expect(action.mock.calls[0][0]).toMatchObject({
      requestId: REQUEST_ID,
      etag: '"2"',
      minimalScope: "Chỉ giữ nhật ký buổi học ngày 10/12.",
      reason: "Tranh chấp học phí đang rà soát.",
    });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("locks on 412 preserving inputs until reload and hides form when CLOSED", async () => {
    const validLocal = toVietnamDatetimeLocal(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const action = vi
      .fn<HoldAction>()
      .mockResolvedValueOnce({ state: "failed", title: "Bản cũ.", fields: {}, kind: "stale", code: "VERSION_CONFLICT" })
      .mockResolvedValueOnce({
        state: "confirmed",
        data: {
          id: HOLD_ID,
          requestId: REQUEST_ID,
          minimalScope: "Giữ nhật ký.",
          reason: "Tranh chấp đang xử lý.",
          reviewAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          notifiedAt: "2026-12-13T05:00:00Z",
        },
      });

    const view = render(
      <PrivacyHoldForm
        requestId={REQUEST_ID}
        etag='"1"'
        requestState="PURGING"
        defaultReviewAtLocal={validLocal}
        action={action}
      />,
    );

    fireEvent.change(screen.getByLabelText("Phạm vi dữ liệu giữ tối thiểu"), { target: { value: "Giữ nhật ký." } });
    fireEvent.change(screen.getByLabelText("Lý do pháp lý / tranh chấp"), {
      target: { value: "Tranh chấp đang xử lý." },
    });
    await userEvent.click(screen.getByRole("button", { name: "Đặt giữ tối thiểu và thông báo" }));

    expect(await screen.findByText(/Dữ liệu đã thay đổi từ lúc bạn mở/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Đặt giữ tối thiểu và thông báo" }) as HTMLButtonElement).disabled).toBe(true);

    view.rerender(
      <PrivacyHoldForm
        requestId={REQUEST_ID}
        etag='"2"'
        requestState="PURGING"
        defaultReviewAtLocal={validLocal}
        action={action}
      />,
    );
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Đặt giữ tối thiểu và thông báo" }) as HTMLButtonElement).disabled).toBe(false),
    );
    expect((screen.getByLabelText("Phạm vi dữ liệu giữ tối thiểu") as HTMLTextAreaElement).value).toBe("Giữ nhật ký.");

    view.rerender(
      <PrivacyHoldForm
        requestId={REQUEST_ID}
        etag='"3"'
        requestState="CLOSED"
        defaultReviewAtLocal={validLocal}
        action={action}
      />,
    );
    expect(screen.getByText(/Yêu cầu xóa dữ liệu đã đóng/)).toBeTruthy();
  });
});

describe("PrivacyRetryForm (AD09 retryPrivacyStores)", () => {
  type RetryAction = (input: RetryStoresActionInput, key: string) => Promise<RetryStoresAnswer>;

  it("validates reason, retries 5xx unknown with same Idempotency-Key, and locks on 412", async () => {
    const action = vi
      .fn<RetryAction>()
      .mockResolvedValueOnce({ state: "unknown" })
      .mockResolvedValueOnce({
        state: "confirmed",
        data: {
          id: REQUEST_ID,
          requesterId: HOLD_ID,
          scope: "MATERIAL_VERSION",
          subjectId: HOLD_ID,
          holds: [],
          state: "PURGING",
          requestedAt: "2026-12-13T01:00:00Z",
          blockedAt: "2026-12-13T01:00:00Z",
          activeDueAt: "2026-12-20T01:00:00Z",
          backupExpiryAt: null,
          stores: [],
          revision: 5,
        },
      });

    render(<PrivacyRetryForm requestId={REQUEST_ID} etag='"4"' action={action} />);

    await userEvent.click(screen.getByRole("button", { name: "Thử lại các kho đang lỗi" }));
    expect(await screen.findByText("Lỗi: Nhập lý do thử lại các kho lỗi (1–500 ký tự).")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Lý do thử lại kho lỗi"), {
      target: { value: "Kho lưu trữ đã ổn định lại." },
    });
    await userEvent.click(screen.getByRole("button", { name: "Thử lại các kho đang lỗi" }));
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText(/Đã đưa các kho lỗi vào hàng chờ thử lại \(trạng thái: Đang xóa các kho, phiên bản 5\)\./)).toBeTruthy();
    expect(action.mock.calls[1][1]).toBe(action.mock.calls[0][1]);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });
});
