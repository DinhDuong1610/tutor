// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AppendMessageAnswer,
  AppendMessageInput,
  ApproveAccessAnswer,
  ApproveAccessInput,
  AssignCaseAnswer,
  AssignCaseInput,
  RequestAccessAnswer,
  RequestAccessInput,
  RevokeAccessAnswer,
  RevokeAccessInput,
  TransitionCaseActionInput,
  TransitionCaseAnswer,
} from "./actions";
import { CaseAssignmentForm } from "./case-assignment-form";
import { CaseMessagesPanel } from "./case-messages-panel";
import { CaseTransitionForm } from "./case-transition-form";
import { GrantApproveForm } from "./grant-approve-form";
import { GrantRequestForm } from "./grant-request-form";
import { GrantRevokeForm } from "./grant-revoke-form";
import { LookupIdForm } from "./lookup-id-form";
import { toVietnamDatetimeLocal } from "./status";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));

const CASE_ID = "11111111-1111-1111-1111-111111111111";
const ASSIGNEE_ID = "22222222-2222-2222-2222-222222222222";
const MATERIAL_VERSION_ID = "33333333-3333-3333-3333-333333333333";
const REQUEST_ID = "44444444-4444-4444-4444-444444444444";
const GRANT_ID = "55555555-5555-5555-5555-555555555555";
const REPORTER_ID = "66666666-6666-6666-6666-666666666666";

afterEach(() => {
  cleanup();
  refresh.mockReset();
  push.mockReset();
});

describe("CaseAssignmentForm (AD06/AD07)", () => {
  type Action = (input: AssignCaseInput, key: string) => Promise<AssignCaseAnswer>;

  it("validates UUID before sending, submits with If-Match, and refreshes on confirm", async () => {
    const action = vi.fn<Action>().mockResolvedValue({
      state: "confirmed",
      data: { id: CASE_ID, state: "NEW", revision: 2 },
    });
    render(<CaseAssignmentForm caseId={CASE_ID} etag='"1"' action={action} />);

    await userEvent.type(screen.getByLabelText("Mã người xử lý (UUID)"), "khong-hop-le");
    await userEvent.click(screen.getByRole("button", { name: "Phân công vụ việc" }));
    expect(await screen.findByText("Lỗi: Nhập mã người xử lý đúng định dạng UUID.")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText("Mã người xử lý (UUID)"));
    await userEvent.type(screen.getByLabelText("Mã người xử lý (UUID)"), ASSIGNEE_ID);
    await userEvent.click(screen.getByRole("button", { name: "Phân công vụ việc" }));

    expect(await screen.findByText("Đã phân công vụ việc 11111111 (phiên bản 2).")).toBeTruthy();
    expect(action.mock.calls[0][0]).toEqual({ caseId: CASE_ID, assigneeId: ASSIGNEE_ID, etag: '"1"' });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("locks on 412 stale revision until reload brings a new ETag and preserves input", async () => {
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ state: "failed", title: "Bản cũ.", fields: {}, kind: "stale", code: "VERSION_CONFLICT" })
      .mockResolvedValueOnce({ state: "confirmed", data: { id: CASE_ID, state: "NEW", revision: 3 } });
    const view = render(<CaseAssignmentForm caseId={CASE_ID} etag='"1"' action={action} />);

    await userEvent.type(screen.getByLabelText("Mã người xử lý (UUID)"), ASSIGNEE_ID);
    await userEvent.click(screen.getByRole("button", { name: "Phân công vụ việc" }));

    expect(await screen.findByText(/Dữ liệu đã thay đổi từ lúc bạn mở/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Phân công vụ việc" }) as HTMLButtonElement).disabled).toBe(true);

    view.rerender(<CaseAssignmentForm caseId={CASE_ID} etag='"2"' action={action} />);
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Phân công vụ việc" }) as HTMLButtonElement).disabled).toBe(false),
    );
    expect((screen.getByLabelText("Mã người xử lý (UUID)") as HTMLInputElement).value).toBe(ASSIGNEE_ID);
    await userEvent.click(screen.getByRole("button", { name: "Phân công vụ việc" }));
    expect(await screen.findByText(/Đã phân công vụ việc/)).toBeTruthy();
  });
});

describe("CaseTransitionForm (AD07, AC-UC14-04)", () => {
  type Action = (input: TransitionCaseActionInput, key: string) => Promise<TransitionCaseAnswer>;

  it("warns NEW cases need assignment first and exposes only valid transitions", () => {
    render(
      <CaseTransitionForm
        caseId={CASE_ID}
        etag='"1"'
        caseState="NEW"
        currentResolution={null}
        action={vi.fn<Action>()}
      />,
    );

    expect(screen.getByText(/Vụ việc mới cần được phân công người xử lý/)).toBeTruthy();
    expect(screen.getByRole("radio", { name: /^Tiếp nhận xử lý/ })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: /^Đã giải quyết/ })).toBeNull();
  });

  it("requires a result when resolving an IN_PROGRESS case and submits with If-Match", async () => {
    const action = vi.fn<Action>().mockResolvedValue({
      state: "confirmed",
      data: { id: CASE_ID, state: "RESOLVED", revision: 4, resolution: "Đã cập nhật lịch đúng." },
    });
    render(
      <CaseTransitionForm
        caseId={CASE_ID}
        etag='"3"'
        caseState="IN_PROGRESS"
        currentResolution={null}
        action={action}
      />,
    );

    await userEvent.click(screen.getByRole("radio", { name: /^Đã giải quyết/ }));
    await userEvent.type(screen.getByLabelText("Lý do chuyển trạng thái"), "Đã kiểm tra xong.");
    await userEvent.click(screen.getByRole("button", { name: "Cập nhật trạng thái" }));

    expect(await screen.findByText("Lỗi: Nhập kết quả xử lý khi đánh dấu đã giải quyết (1–2.000 ký tự).")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText("Kết quả xử lý"), "Đã cập nhật lịch đúng.");
    await userEvent.click(screen.getByRole("button", { name: "Cập nhật trạng thái" }));

    expect(await screen.findByText("Đã chuyển vụ việc sang trạng thái: Đã giải quyết.")).toBeTruthy();
    expect(action.mock.calls[0][0]).toEqual({
      caseId: CASE_ID,
      etag: '"3"',
      state: "RESOLVED",
      reason: "Đã kiểm tra xong.",
      result: "Đã cập nhật lịch đúng.",
    });
  });

  it("retries an unknown outcome with the same Idempotency-Key when reopening a RESOLVED case", async () => {
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ state: "unknown" })
      .mockResolvedValueOnce({
        state: "confirmed",
        data: { id: CASE_ID, state: "IN_PROGRESS", revision: 5, resolution: "Kết quả cũ" },
      });
    render(
      <CaseTransitionForm
        caseId={CASE_ID}
        etag='"4"'
        caseState="RESOLVED"
        currentResolution="Kết quả cũ"
        action={action}
      />,
    );

    await userEvent.click(screen.getByRole("radio", { name: /^Mở lại vụ việc/ }));
    await userEvent.type(screen.getByLabelText("Lý do chuyển trạng thái"), "Phụ huynh bổ sung bằng chứng.");
    await userEvent.click(screen.getByRole("button", { name: "Cập nhật trạng thái" }));
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Đã chuyển vụ việc sang trạng thái: Đang xử lý.")).toBeTruthy();
    expect(action.mock.calls[1][1]).toBe(action.mock.calls[0][1]);
  });
});

describe("CaseMessagesPanel (AD07)", () => {
  type Action = (input: AppendMessageInput, key: string) => Promise<AppendMessageAnswer>;

  it("renders empty state, thread messages with pagination, and appends a message", async () => {
    const action = vi.fn<Action>().mockResolvedValue({
      state: "confirmed",
      data: {
        id: REQUEST_ID,
        caseId: CASE_ID,
        authorId: ASSIGNEE_ID,
        text: "Đã tiếp nhận phản ánh.",
        audience: "REPORTER_AND_SUPPORT",
        createdAt: "2026-12-13T05:00:00Z",
      },
    });
    const emptyView = render(
      <CaseMessagesPanel
        caseId={CASE_ID}
        etag='"1"'
        reporterId={REPORTER_ID}
        messagesResult={{ status: "ok", data: { items: [], nextCursor: null } }}
        action={action}
      />,
    );
    expect(screen.getByText("Chưa có phản hồi nào trong vụ việc này.")).toBeTruthy();
    emptyView.unmount();

    render(
      <CaseMessagesPanel
        caseId={CASE_ID}
        etag='"1"'
        reporterId={REPORTER_ID}
        messagesResult={{
          status: "ok",
          data: {
            items: [
              {
                id: "m1",
                caseId: CASE_ID,
                authorId: REPORTER_ID,
                text: "Tài liệu buổi học bị lỗi trang 3.",
                audience: "REPORTER_AND_SUPPORT",
                createdAt: "2026-12-13T04:00:00Z",
              },
            ],
            nextCursor: "cursor-2",
          },
        }}
        action={action}
      />,
    );

    expect(screen.getByText("Người báo (66666666)")).toBeTruthy();
    expect(screen.getByText("Tài liệu buổi học bị lỗi trang 3.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem thêm phản hồi" }).getAttribute("href")).toBe(
      `/admin/cases/${CASE_ID}?msgCursor=cursor-2`,
    );

    await userEvent.type(screen.getByLabelText("Thêm phản hồi mới"), "Đã tiếp nhận phản ánh.");
    await userEvent.click(screen.getByRole("button", { name: "Gửi phản hồi" }));

    expect(await screen.findByText("Đã thêm phản hồi vào vụ việc.")).toBeTruthy();
    expect((screen.getByLabelText("Thêm phản hồi mới") as HTMLTextAreaElement).value).toBe("");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("shows forbidden state when listCaseMessages returns 403", () => {
    render(
      <CaseMessagesPanel
        caseId={CASE_ID}
        etag='"1"'
        reporterId={REPORTER_ID}
        messagesResult={{ status: "forbidden" }}
        action={vi.fn<Action>()}
      />,
    );
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
  });
});

describe("Temporary 24h grant flow (AD07, INV-04, CR-006)", () => {
  type ReqAction = (input: RequestAccessInput, key: string) => Promise<RequestAccessAnswer>;
  type ApproveAction = (input: ApproveAccessInput, key: string) => Promise<ApproveAccessAnswer>;
  type RevokeAction = (input: RevokeAccessInput, key: string) => Promise<RevokeAccessAnswer>;

  it("validates <= 24h window and submits requestSupportAccess with VIEW_ORIGINAL", async () => {
    const requestedUntilIso = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    const validLocal = toVietnamDatetimeLocal(requestedUntilIso);
    const over24Local = toVietnamDatetimeLocal(Date.now() + 26 * 60 * 60 * 1000);

    const action = vi.fn<ReqAction>().mockResolvedValue({
      state: "confirmed",
      data: {
        id: REQUEST_ID,
        caseId: CASE_ID,
        materialVersionId: MATERIAL_VERSION_ID,
        requesterId: ASSIGNEE_ID,
        purpose: "Đối chiếu lỗi công thức ở trang 3.",
        state: "PENDING",
        requestedUntil: requestedUntilIso,
        revision: 1,
      },
    });
    render(
      <GrantRequestForm
        caseId={CASE_ID}
        etag='"2"'
        caseState="IN_PROGRESS"
        defaultRequestedUntilLocal={over24Local}
        action={action}
      />,
    );

    await userEvent.type(screen.getByLabelText("Mã phiên bản học liệu (UUID)"), MATERIAL_VERSION_ID);
    await userEvent.type(screen.getByLabelText("Mục đích xin quyền"), "Đối chiếu lỗi công thức ở trang 3.");
    await userEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu quyền tạm" }));

    expect(await screen.findByText("Lỗi: Quyền tạm chỉ được xin tối đa 24 giờ kể từ hiện tại.")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Thời hạn yêu cầu (giờ Việt Nam, tối đa 24 giờ)"), {
      target: { value: validLocal },
    });
    await userEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu quyền tạm" }));

    expect(
      await screen.findByText(/Đã gửi yêu cầu quyền tạm 44444444\. Chưa đọc được nội dung cho tới khi chủ sở hữu nguồn chấp thuận\./),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở yêu cầu quyền tạm" }).getAttribute("href")).toBe(
      `/admin/support-grants/requests/${REQUEST_ID}`,
    );
  });

  it("approves a grant request and wires the returned ETag into immediate revocation", async () => {
    const requestedUntilIso = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
    const approveAction = vi.fn<ApproveAction>().mockResolvedValue({
      state: "confirmed",
      data: {
        etag: '"1"',
        grant: {
          id: GRANT_ID,
          requestId: REQUEST_ID,
          granteeId: ASSIGNEE_ID,
          approvedBy: REPORTER_ID,
          capability: "VIEW_ORIGINAL",
          expiresAt: requestedUntilIso,
          revokedAt: null,
          revision: 1,
        },
      },
    });
    const revokeAction = vi.fn<RevokeAction>().mockResolvedValue({
      state: "confirmed",
      data: { operationId: REQUEST_ID, state: "SUCCEEDED", traceId: "0".repeat(32) },
    });

    render(
      <GrantApproveForm
        grantRequestId={REQUEST_ID}
        caseId={CASE_ID}
        etag='"1"'
        requestedUntil={requestedUntilIso}
        approveAction={approveAction}
        revokeAction={revokeAction}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Chấp thuận quyền tạm" }));

    expect(await screen.findByText(/Đã cấp quyền tạm 55555555 \(VIEW_ORIGINAL\)/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem tài liệu gốc (VIEW_ORIGINAL)" }).getAttribute("href")).toBe(
      `/admin/support-grants/${GRANT_ID}/original`,
    );

    // Immediate revoke uses the ETag returned by approveSupportAccess without asking for manual ETag input.
    expect(screen.queryByLabelText("ETag phiên bản quyền tạm (If-Match)")).toBeNull();
    await userEvent.type(screen.getByLabelText("Lý do thu hồi"), "Đã kiểm tra xong nội dung.");
    await userEvent.click(screen.getByRole("button", { name: "Thu hồi quyền tạm" }));

    expect(await screen.findByText(/Đã thu hồi quyền tạm \(mã lệnh 44444444\)/)).toBeTruthy();
    expect(revokeAction.mock.calls[0][0]).toEqual({
      grantId: GRANT_ID,
      etag: '"1"',
      reason: "Đã kiểm tra xong nội dung.",
    });
    expect((screen.getByRole("button", { name: "Thu hồi quyền tạm" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("requires manual ETag when GrantRevokeForm opens standalone without initialEtag", async () => {
    const revokeAction = vi.fn<RevokeAction>();
    render(<GrantRevokeForm grantId={GRANT_ID} action={revokeAction} />);

    await userEvent.type(screen.getByLabelText("Lý do thu hồi"), "Thu hồi sớm.");
    await userEvent.click(screen.getByRole("button", { name: "Thu hồi quyền tạm" }));

    expect(await screen.findByText("Lỗi: Nhập ETag của quyền tạm (If-Match).")).toBeTruthy();
    expect(revokeAction).not.toHaveBeenCalled();
  });

  it("LookupIdForm validates UUID and routes to the target page", async () => {
    render(
      <LookupIdForm
        id="lookup-test"
        label="Mã quyền tạm"
        buttonLabel="Mở quyền tạm"
        basePath="/admin/support-grants"
      />,
    );

    await userEvent.type(screen.getByLabelText("Mã quyền tạm"), "invalid");
    await userEvent.click(screen.getByRole("button", { name: "Mở quyền tạm" }));
    expect(await screen.findByText("Lỗi: Nhập mã đúng định dạng UUID.")).toBeTruthy();

    await userEvent.clear(screen.getByLabelText("Mã quyền tạm"));
    await userEvent.type(screen.getByLabelText("Mã quyền tạm"), GRANT_ID);
    await userEvent.click(screen.getByRole("button", { name: "Mở quyền tạm" }));
    expect(push).toHaveBeenCalledWith(`/admin/support-grants/${GRANT_ID}`);
  });
});
