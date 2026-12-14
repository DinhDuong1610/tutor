// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  HoldMinimalActionInput,
  HoldMinimalAnswer,
  ReleaseHoldActionInput,
  ReleaseHoldAnswer,
  RetryStoresActionInput,
  RetryStoresAnswer,
} from "./actions";
import { PrivacyHoldForm } from "./privacy-hold-form";
import { PrivacyReleaseHoldForm } from "./privacy-release-hold-form";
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

  it("shows Vietnamese business guidance and reload button when retry returns 409 state conflict", async () => {
    const action = vi.fn<RetryAction>().mockResolvedValueOnce({
      state: "failed",
      title: "Conflict",
      fields: {},
      kind: "conflict",
      code: "PRIVACY_RETRY_STATE_CONFLICT",
    });

    render(<PrivacyRetryForm requestId={REQUEST_ID} etag='"4"' action={action} />);

    fireEvent.change(screen.getByLabelText("Lý do thử lại kho lỗi"), {
      target: { value: "Thử lại sau bảo trì." },
    });
    await userEvent.click(screen.getByRole("button", { name: "Thử lại các kho đang lỗi" }));

    expect(
      await screen.findByText(/Trạng thái xử lý các kho dữ liệu đã thay đổi từ lúc bạn mở\. Tải lại để xem trạng thái mới nhất\./),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
    expect((screen.getByLabelText("Lý do thử lại kho lỗi") as HTMLTextAreaElement).value).toBe("Thử lại sau bảo trì.");
    expect(screen.queryByText(/\(FAILED\)/)).toBeNull();
  });
});

describe("PrivacyReleaseHoldForm (AD09 releaseMinimalPrivacyHold, FK-15)", () => {
  type ReleaseAction = (input: ReleaseHoldActionInput, key: string) => Promise<ReleaseHoldAnswer>;

  it("opens on 'Giải phóng', requires reason, submits with Idempotency-Key & If-Match, and refreshes on confirm", async () => {
    const action = vi.fn<ReleaseAction>().mockResolvedValue({
      state: "confirmed",
      data: {
        id: HOLD_ID,
        requestId: REQUEST_ID,
        minimalScope: "Chỉ giữ nhật ký buổi học.",
        reason: "Tranh chấp đã chốt.",
        reviewAt: "2026-12-13T05:00:00Z",
        notifiedAt: "2026-12-12T05:00:00Z",
        releasedAt: "2026-12-14T03:30:00Z",
      },
    });

    render(<PrivacyReleaseHoldForm requestId={REQUEST_ID} holdId={HOLD_ID} etag='"3"' action={action} />);

    expect(screen.queryByLabelText("Lý do giải phóng giữ tối thiểu")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Giải phóng" }));

    const reasonInput = screen.getByLabelText("Lý do giải phóng giữ tối thiểu");
    expect(document.activeElement).toBe(reasonInput);

    await userEvent.click(screen.getByRole("button", { name: "Hủy" }));
    expect(screen.queryByLabelText("Lý do giải phóng giữ tối thiểu")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Giải phóng" }));
    await userEvent.click(screen.getByRole("button", { name: "Giải phóng giữ tối thiểu" }));
    expect(await screen.findByText("Lỗi: Nhập lý do giải phóng giữ tối thiểu (1–2.000 ký tự).")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Lý do giải phóng giữ tối thiểu"), {
      target: { value: "Đã hoàn tất đối soát tranh chấp." },
    });
    await userEvent.click(screen.getByRole("button", { name: "Giải phóng giữ tối thiểu" }));

    expect(
      await screen.findByText(/Đã giải phóng giữ tối thiểu 22222222 lúc 10:30 14\/12\/2026/),
    ).toBeTruthy();
    expect(action.mock.calls[0][0]).toEqual({
      requestId: REQUEST_ID,
      holdId: HOLD_ID,
      etag: '"3"',
      reason: "Đã hoàn tất đối soát tranh chấp.",
    });
    expect(action.mock.calls[0][1]).toMatch(/^[0-9a-f]{32}$/);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("handles 409 conflict, 412 stale ETag lock with reload, and 5xx unknown retry with same key", async () => {
    const action = vi
      .fn<ReleaseAction>()
      .mockResolvedValueOnce({
        state: "failed",
        title: "Giữ tối thiểu này đã được giải phóng trước đó.",
        fields: {},
        kind: "conflict",
        code: "PRIVACY_HOLD_ALREADY_RELEASED",
      })
      .mockResolvedValueOnce({
        state: "failed",
        title: "Bản cũ.",
        fields: {},
        kind: "stale",
        code: "VERSION_CONFLICT",
      })
      .mockResolvedValueOnce({ state: "unknown" })
      .mockResolvedValueOnce({
        state: "confirmed",
        data: {
          id: HOLD_ID,
          requestId: REQUEST_ID,
          minimalScope: "Chỉ giữ nhật ký.",
          reason: "Tranh chấp.",
          reviewAt: "2026-12-13T05:00:00Z",
          notifiedAt: "2026-12-12T05:00:00Z",
          releasedAt: "2026-12-14T04:00:00Z",
        },
      });

    const view = render(<PrivacyReleaseHoldForm requestId={REQUEST_ID} holdId={HOLD_ID} etag='"1"' action={action} />);

    await userEvent.click(screen.getByRole("button", { name: "Giải phóng" }));
    fireEvent.change(screen.getByLabelText("Lý do giải phóng giữ tối thiểu"), {
      target: { value: "Giải phóng phần dữ liệu đang giữ." },
    });

    await userEvent.click(screen.getByRole("button", { name: "Giải phóng giữ tối thiểu" }));
    expect(await screen.findByText("Giữ tối thiểu này đã được giải phóng trước đó.")).toBeTruthy();
    expect((screen.getByLabelText("Lý do giải phóng giữ tối thiểu") as HTMLTextAreaElement).value).toBe(
      "Giải phóng phần dữ liệu đang giữ.",
    );

    await userEvent.click(screen.getByRole("button", { name: "Giải phóng giữ tối thiểu" }));
    expect(await screen.findByText(/Dữ liệu đã thay đổi từ lúc bạn mở/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Giải phóng giữ tối thiểu" }) as HTMLButtonElement).disabled).toBe(true);

    view.rerender(<PrivacyReleaseHoldForm requestId={REQUEST_ID} holdId={HOLD_ID} etag='"2"' action={action} />);
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Giải phóng giữ tối thiểu" }) as HTMLButtonElement).disabled).toBe(false),
    );
    expect((screen.getByLabelText("Lý do giải phóng giữ tối thiểu") as HTMLTextAreaElement).value).toBe(
      "Giải phóng phần dữ liệu đang giữ.",
    );

    await userEvent.click(screen.getByRole("button", { name: "Giải phóng giữ tối thiểu" }));
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText(/Đã giải phóng giữ tối thiểu 22222222/)).toBeTruthy();
    expect(action.mock.calls[3][1]).toBe(action.mock.calls[2][1]);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });
});
