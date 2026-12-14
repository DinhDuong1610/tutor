// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RestrictionActionInput, RestrictionAnswer } from "./actions";
import { AccountLookupForm } from "./account-lookup-form";
import { AccountRestrictionForm } from "./account-restriction-form";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));

const ACCOUNT_ID = "11111111-1111-1111-1111-111111111111";
const CASE_ID = "22222222-2222-2222-2222-222222222222";
const OP_ID = "33333333-3333-3333-3333-333333333333";

afterEach(() => {
  cleanup();
  refresh.mockReset();
  push.mockReset();
});

describe("AccountRestrictionForm (AD05)", () => {
  type Action = (input: RestrictionActionInput, key: string) => Promise<RestrictionAnswer>;

  it("requires caseId for SUPPORT when not opened from a case, and locks with prefilled caseId", async () => {
    const lockAction = vi.fn<Action>().mockResolvedValue({
      state: "confirmed",
      data: { operationId: OP_ID, state: "SUCCEEDED", traceId: "0".repeat(32) },
    });
    const unlockAction = vi.fn<Action>();

    const first = render(
      <AccountRestrictionForm
        accountId={ACCOUNT_ID}
        accountRole="TUTOR"
        accountStatus="ACTIVE"
        etag='"1"'
        requiresCaseId={true}
        lockAction={lockAction}
        unlockAction={unlockAction}
      />,
    );

    expect(screen.getByLabelText("Mã vụ việc liên quan").getAttribute("placeholder")).toBe("Nhập mã vụ việc liên quan");
    await userEvent.type(screen.getByLabelText("Lý do khóa tài khoản"), "Vi phạm quy tắc lớp học.");
    await userEvent.click(screen.getByRole("button", { name: "Khóa tài khoản và thu hồi phiên" }));
    expect(await screen.findByText("Lỗi: Nhập mã vụ việc mở liên quan đúng định dạng UUID.")).toBeTruthy();
    expect(lockAction).not.toHaveBeenCalled();
    first.unmount();

    render(
      <AccountRestrictionForm
        accountId={ACCOUNT_ID}
        accountRole="TUTOR"
        accountStatus="ACTIVE"
        etag='"1"'
        initialCaseId={CASE_ID}
        requiresCaseId={true}
        lockAction={lockAction}
        unlockAction={unlockAction}
      />,
    );

    await userEvent.type(screen.getByLabelText("Lý do khóa tài khoản"), "Khóa tạm theo vụ việc 22222222.");
    await userEvent.click(screen.getByRole("button", { name: "Khóa tài khoản và thu hồi phiên" }));

    expect(
      await screen.findByText(/Đã khóa tài khoản 11111111 \(mã lệnh 33333333\).*loại khỏi gợi ý mới/),
    ).toBeTruthy();
    expect(lockAction.mock.calls[0][0]).toEqual({
      accountId: ACCOUNT_ID,
      etag: '"1"',
      caseId: CASE_ID,
      reason: "Khóa tạm theo vụ việc 22222222.",
    });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("locks on 412 stale revision until reload brings a new ETag and preserves reason", async () => {
    const lockAction = vi
      .fn<Action>()
      .mockResolvedValueOnce({ state: "failed", title: "Bản cũ.", fields: {}, kind: "stale", code: "VERSION_CONFLICT" })
      .mockResolvedValueOnce({
        state: "confirmed",
        data: { operationId: OP_ID, state: "SUCCEEDED", traceId: "0".repeat(32) },
      });

    const view = render(
      <AccountRestrictionForm
        accountId={ACCOUNT_ID}
        accountRole="PARENT"
        accountStatus="ACTIVE"
        etag='"1"'
        requiresCaseId={false}
        lockAction={lockAction}
        unlockAction={vi.fn<Action>()}
      />,
    );

    await userEvent.type(screen.getByLabelText("Lý do khóa tài khoản"), "Tạm khóa theo yêu cầu điều phối.");
    await userEvent.click(screen.getByRole("button", { name: "Khóa tài khoản và thu hồi phiên" }));

    expect(await screen.findByText(/Dữ liệu đã thay đổi từ lúc bạn mở/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Khóa tài khoản và thu hồi phiên" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    view.rerender(
      <AccountRestrictionForm
        accountId={ACCOUNT_ID}
        accountRole="PARENT"
        accountStatus="ACTIVE"
        etag='"2"'
        requiresCaseId={false}
        lockAction={lockAction}
        unlockAction={vi.fn<Action>()}
      />,
    );

    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Khóa tài khoản và thu hồi phiên" }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    expect((screen.getByLabelText("Lý do khóa tài khoản") as HTMLTextAreaElement).value).toBe(
      "Tạm khóa theo yêu cầu điều phối.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Khóa tài khoản và thu hồi phiên" }));
    expect(await screen.findByText(/Đã khóa tài khoản 11111111/)).toBeTruthy();
  });

  it("unlocks a LOCKED account and retries unknown with the same Idempotency-Key", async () => {
    const unlockAction = vi
      .fn<Action>()
      .mockResolvedValueOnce({ state: "unknown" })
      .mockResolvedValueOnce({
        state: "confirmed",
        data: { operationId: OP_ID, state: "SUCCEEDED", traceId: "0".repeat(32) },
      });

    render(
      <AccountRestrictionForm
        accountId={ACCOUNT_ID}
        accountRole="TUTOR"
        accountStatus="LOCKED"
        etag='"4"'
        initialCaseId={CASE_ID}
        requiresCaseId={true}
        lockAction={vi.fn<Action>()}
        unlockAction={unlockAction}
      />,
    );

    expect(
      screen.getByText("Mở khóa cho phép người dùng đăng nhập lại bằng phiên mới. Mọi phiên cũ đã phát hành trước khi khóa vẫn vô hiệu."),
    ).toBeTruthy();

    await userEvent.type(screen.getByLabelText("Lý do mở khóa tài khoản"), "Đã hoàn tất đối chiếu.");
    await userEvent.click(screen.getByRole("button", { name: "Mở khóa tài khoản" }));
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText(/Đã mở khóa tài khoản 11111111/)).toBeTruthy();
    expect(unlockAction.mock.calls[1][1]).toBe(unlockAction.mock.calls[0][1]);
  });

  it("shows read-only notice for DELETED and UNVERIFIED accounts", () => {
    const deleted = render(
      <AccountRestrictionForm
        accountId={ACCOUNT_ID}
        accountRole="TUTOR"
        accountStatus="DELETED"
        etag='"5"'
        requiresCaseId={false}
        lockAction={vi.fn<Action>()}
        unlockAction={vi.fn<Action>()}
      />,
    );
    expect(screen.getByText(/Tài khoản đã ở trạng thái đã xóa/)).toBeTruthy();
    deleted.unmount();

    render(
      <AccountRestrictionForm
        accountId={ACCOUNT_ID}
        accountRole="PARENT"
        accountStatus="UNVERIFIED"
        etag='"6"'
        requiresCaseId={false}
        lockAction={vi.fn<Action>()}
        unlockAction={vi.fn<Action>()}
      />,
    );
    expect(screen.getByText(/Tài khoản chưa xác minh email nên chưa thể thực hiện khóa hoặc mở khóa/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Khóa tài khoản|Mở khóa tài khoản/ })).toBeNull();
  });

  it("keeps lock confirmation message after router refresh flips accountStatus to LOCKED and handles 409 conflict", async () => {
    const lockAction = vi
      .fn<Action>()
      .mockResolvedValueOnce({
        state: "failed",
        title: "Yêu cầu không được chấp nhận.",
        fields: {},
        kind: "conflict",
        code: "ACCOUNT_STATE_CONFLICT",
      })
      .mockResolvedValueOnce({
        state: "confirmed",
        data: { operationId: OP_ID, state: "SUCCEEDED", traceId: "0".repeat(32) },
      });

    const view = render(
      <AccountRestrictionForm
        accountId={ACCOUNT_ID}
        accountRole="TUTOR"
        accountStatus="ACTIVE"
        etag='"1"'
        requiresCaseId={false}
        lockAction={lockAction}
        unlockAction={vi.fn<Action>()}
      />,
    );

    await userEvent.type(screen.getByLabelText("Lý do khóa tài khoản"), "Kiểm tra khóa và xung đột.");
    await userEvent.click(screen.getByRole("button", { name: "Khóa tài khoản và thu hồi phiên" }));
    expect(
      await screen.findByText(/Trạng thái tài khoản đã thay đổi từ lúc bạn mở\. Tải lại để xem trạng thái hiện tại\./),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
    expect((screen.getByLabelText("Lý do khóa tài khoản") as HTMLTextAreaElement).value).toBe(
      "Kiểm tra khóa và xung đột.",
    );

    await userEvent.click(screen.getByRole("button", { name: "Khóa tài khoản và thu hồi phiên" }));
    expect(await screen.findByText(/Đã khóa tài khoản 11111111/)).toBeTruthy();

    view.rerender(
      <AccountRestrictionForm
        accountId={ACCOUNT_ID}
        accountRole="TUTOR"
        accountStatus="LOCKED"
        etag='"2"'
        requiresCaseId={false}
        lockAction={lockAction}
        unlockAction={vi.fn<Action>()}
      />,
    );
    expect(screen.getByText(/Đã khóa tài khoản 11111111/)).toBeTruthy();
    expect(screen.queryByText(/Đã mở khóa tài khoản 11111111/)).toBeNull();
  });
});

describe("AccountLookupForm (AD05 class member lookup)", () => {
  it("validates UUID and preserves caseId when navigating to AD05 account detail", async () => {
    render(<AccountLookupForm caseId={CASE_ID} />);
    expect(screen.getByLabelText("Mã tài khoản (UUID)").getAttribute("placeholder")).toBe("Nhập mã tài khoản cần tra cứu");

    await userEvent.type(screen.getByLabelText("Mã tài khoản (UUID)"), "not-uuid");
    await userEvent.click(screen.getByRole("button", { name: "Mở hồ sơ hạn chế tài khoản" }));
    expect(await screen.findByText("Lỗi: Nhập mã tài khoản đúng định dạng UUID.")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText("Mã tài khoản (UUID)"));
    await userEvent.type(screen.getByLabelText("Mã tài khoản (UUID)"), ACCOUNT_ID);
    await userEvent.click(screen.getByRole("button", { name: "Mở hồ sơ hạn chế tài khoản" }));
    expect(push).toHaveBeenCalledWith(`/admin/accounts/${ACCOUNT_ID}?caseId=${CASE_ID}`);
  });
});
