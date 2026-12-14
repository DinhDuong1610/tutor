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
import { CaseAssigneeFilter } from "./case-filters";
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
const MANAGER_ID = "77777777-7777-7777-7777-777777777777";

const STAFF_LIST = [
  { accountId: MANAGER_ID, displayName: "Lê Minh Điều Phối" },
  { accountId: ASSIGNEE_ID, displayName: "Trần Thị Hỗ Trợ" },
];

afterEach(() => {
  cleanup();
  refresh.mockReset();
  push.mockReset();
});

describe("CaseAssignmentForm (AD06/AD07 with listSupportStaff)", () => {
  type Action = (input: AssignCaseInput, key: string) => Promise<AssignCaseAnswer>;

  it("selects staff from listSupportStaff, supports self-assign, and refreshes on confirm", async () => {
    const action = vi.fn<Action>().mockResolvedValue({
      state: "confirmed",
      data: { id: CASE_ID, state: "NEW", revision: 2 },
    });
    render(
      <CaseAssignmentForm
        caseId={CASE_ID}
        etag='"1"'
        currentAssigneeId={null}
        currentAccountId={MANAGER_ID}
        staffResult={{ status: "ok", data: STAFF_LIST }}
        action={action}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Phân công vụ việc" }));
    expect(await screen.findByText("Lỗi: Chọn người xử lý hỗ trợ.")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();

    await userEvent.selectOptions(screen.getByLabelText("Người xử lý hỗ trợ"), ASSIGNEE_ID);
    await userEvent.click(screen.getByRole("button", { name: "Phân công vụ việc" }));

    expect(await screen.findByText("Đã phân công vụ việc 11111111 (phiên bản 2).")).toBeTruthy();
    expect(action.mock.calls[0][0]).toEqual({ caseId: CASE_ID, assigneeId: ASSIGNEE_ID, etag: '"1"' });
    expect(refresh).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: "Tự nhận việc" }));
    expect(action.mock.calls[1][0]).toEqual({ caseId: CASE_ID, assigneeId: MANAGER_ID, etag: '"1"' });
  });

  it("locks on 412 stale revision until reload brings a new ETag and preserves selection", async () => {
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ state: "failed", title: "Bản cũ.", fields: {}, kind: "stale", code: "VERSION_CONFLICT" })
      .mockResolvedValueOnce({ state: "confirmed", data: { id: CASE_ID, state: "NEW", revision: 3 } });
    const view = render(
      <CaseAssignmentForm
        caseId={CASE_ID}
        etag='"1"'
        currentAssigneeId={null}
        currentAccountId={MANAGER_ID}
        staffResult={{ status: "ok", data: STAFF_LIST }}
        action={action}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText("Người xử lý hỗ trợ"), ASSIGNEE_ID);
    await userEvent.click(screen.getByRole("button", { name: "Phân công vụ việc" }));

    expect(await screen.findByText(/Dữ liệu đã thay đổi từ lúc bạn mở/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Phân công vụ việc" }) as HTMLButtonElement).disabled).toBe(true);

    view.rerender(
      <CaseAssignmentForm
        caseId={CASE_ID}
        etag='"2"'
        currentAssigneeId={null}
        currentAccountId={MANAGER_ID}
        staffResult={{ status: "ok", data: STAFF_LIST }}
        action={action}
      />,
    );
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Phân công vụ việc" }) as HTMLButtonElement).disabled).toBe(false),
    );
    expect((screen.getByLabelText("Người xử lý hỗ trợ") as HTMLSelectElement).value).toBe(ASSIGNEE_ID);
    await userEvent.click(screen.getByRole("button", { name: "Phân công vụ việc" }));
    expect(await screen.findByText(/Đã phân công vụ việc/)).toBeTruthy();
  });

  it("shows empty and error states when listSupportStaff fails or has no staff", () => {
    const empty = render(
      <CaseAssignmentForm
        caseId={CASE_ID}
        etag='"1"'
        currentAssigneeId={null}
        currentAccountId={MANAGER_ID}
        staffResult={{ status: "ok", data: [] }}
        action={vi.fn<Action>()}
      />,
    );
    expect(screen.getByText("Chưa có nhân sự hỗ trợ nào để phân công.")).toBeTruthy();
    empty.unmount();

    render(
      <CaseAssignmentForm
        caseId={CASE_ID}
        etag='"1"'
        currentAssigneeId={null}
        currentAccountId={MANAGER_ID}
        staffResult={{ status: "forbidden" }}
        action={vi.fn<Action>()}
      />,
    );
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
  });
});

describe("CaseAssigneeFilter (AD06)", () => {
  it("navigates with queue, state, and selected assigneeId while resetting cursor", async () => {
    render(
      <CaseAssigneeFilter
        queue="ALL"
        state="IN_PROGRESS"
        currentAccountId={MANAGER_ID}
        staff={STAFF_LIST}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText("Lọc theo người xử lý"), ASSIGNEE_ID);
    await userEvent.click(screen.getByRole("button", { name: "Lọc theo người xử lý" }));

    expect(push).toHaveBeenCalledWith(`/admin/cases?queue=ALL&state=IN_PROGRESS&assigneeId=${ASSIGNEE_ID}`);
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

  it("renders empty state, thread messages with audience tags, and appends internal notes", async () => {
    const action = vi.fn<Action>().mockResolvedValue({
      state: "confirmed",
      data: {
        id: REQUEST_ID,
        caseId: CASE_ID,
        authorId: ASSIGNEE_ID,
        text: "Ghi chú nội bộ cần kiểm tra hợp đồng.",
        audience: "INTERNAL_SUPPORT",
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
        grantCursor="g-1"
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
              {
                id: "m2",
                caseId: CASE_ID,
                authorId: ASSIGNEE_ID,
                text: "Đã chuyển nhóm kiểm tra nguồn.",
                audience: "INTERNAL_SUPPORT",
                createdAt: "2026-12-13T04:15:00Z",
              },
            ],
            nextCursor: "cursor-2",
          },
        }}
        action={action}
      />,
    );

    expect(screen.getByText("Người báo (66666666)")).toBeTruthy();
    expect(screen.getByText("Hiển thị với người báo")).toBeTruthy();
    expect(screen.getByText("Ghi chú nội bộ")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem thêm phản hồi" }).getAttribute("href")).toBe(
      `/admin/cases/${CASE_ID}?msgCursor=cursor-2&grantCursor=g-1`,
    );

    await userEvent.click(screen.getByRole("radio", { name: /^Ghi chú nội bộ/ }));
    await userEvent.type(screen.getByLabelText("Thêm phản hồi mới"), "Ghi chú nội bộ cần kiểm tra hợp đồng.");
    await userEvent.click(screen.getByRole("button", { name: "Gửi phản hồi" }));

    expect(await screen.findByText("Đã lưu ghi chú nội bộ vào vụ việc.")).toBeTruthy();
    expect(action.mock.calls[0][0]).toEqual({
      caseId: CASE_ID,
      etag: '"1"',
      text: "Ghi chú nội bộ cần kiểm tra hợp đồng.",
      audience: "INTERNAL_SUPPORT",
    });
    await waitFor(() =>
      expect((screen.getByLabelText("Thêm phản hồi mới") as HTMLTextAreaElement).value).toBe(""),
    );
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

    expect(
      await screen.findByText(/Đã cấp quyền tạm 55555555 \(Xem tài liệu gốc \(tối đa 24 giờ, chỉ xem tại chỗ\)\)/),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem tài liệu gốc" }).getAttribute("href")).toBe(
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

  it("LookupIdForm validates UUID and forwards queryParams such as caseId for AD05", async () => {
    render(
      <LookupIdForm
        id="lookup-test"
        label="Mở tài khoản khác trong vụ việc (UUID)"
        buttonLabel="Mở hồ sơ hạn chế tài khoản"
        basePath="/admin/accounts"
        queryParams={{ caseId: CASE_ID }}
      />,
    );

    await userEvent.type(screen.getByLabelText("Mở tài khoản khác trong vụ việc (UUID)"), "invalid");
    await userEvent.click(screen.getByRole("button", { name: "Mở hồ sơ hạn chế tài khoản" }));
    expect(await screen.findByText("Lỗi: Nhập mã đúng định dạng UUID.")).toBeTruthy();

    await userEvent.clear(screen.getByLabelText("Mở tài khoản khác trong vụ việc (UUID)"));
    await userEvent.type(screen.getByLabelText("Mở tài khoản khác trong vụ việc (UUID)"), GRANT_ID);
    await userEvent.click(screen.getByRole("button", { name: "Mở hồ sơ hạn chế tài khoản" }));
    expect(push).toHaveBeenCalledWith(`/admin/accounts/${GRANT_ID}?caseId=${CASE_ID}`);
  });

  it("maps server 422 requestedUntil/expiresAt field errors and renders 409 conflict guidance with reload", async () => {
    const requestedUntilIso = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
    const validLocal = toVietnamDatetimeLocal(requestedUntilIso);

    const reqAction = vi
      .fn<ReqAction>()
      .mockResolvedValueOnce({
        state: "failed",
        title: "Không hợp lệ.",
        fields: { requestedUntil: "Thời hạn không được vượt quá 24 giờ." },
        kind: "invalid",
      })
      .mockResolvedValueOnce({
        state: "failed",
        title: "Conflict",
        fields: {},
        kind: "conflict",
        code: "SUPPORT_GRANT_STATE_CONFLICT",
      });

    const reqView = render(
      <GrantRequestForm
        caseId={CASE_ID}
        etag='"2"'
        caseState="IN_PROGRESS"
        defaultRequestedUntilLocal={validLocal}
        action={reqAction}
      />,
    );

    await userEvent.type(screen.getByLabelText("Mã phiên bản học liệu (UUID)"), MATERIAL_VERSION_ID);
    await userEvent.type(screen.getByLabelText("Mục đích xin quyền"), "Kiểm tra lỗi server field.");
    await userEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu quyền tạm" }));
    expect(await screen.findByText("Lỗi: Thời hạn không được vượt quá 24 giờ.")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu quyền tạm" }));
    expect(
      await screen.findByText(
        /Trạng thái yêu cầu hoặc quyền truy cập tạm đã thay đổi từ lúc bạn mở\. Tải lại để xem trạng thái hiện tại\./,
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
    reqView.unmount();

    const approveAction = vi.fn<ApproveAction>().mockResolvedValueOnce({
      state: "failed",
      title: "Không hợp lệ.",
      fields: { expiresAt: "Hiệu lực vượt quá đề nghị." },
      kind: "invalid",
    });

    render(
      <GrantApproveForm
        grantRequestId={REQUEST_ID}
        caseId={CASE_ID}
        etag='"1"'
        requestedUntil={requestedUntilIso}
        approveAction={approveAction}
        revokeAction={vi.fn<RevokeAction>()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Chấp thuận quyền tạm" }));
    expect(await screen.findByText("Lỗi: Hiệu lực vượt quá đề nghị.")).toBeTruthy();
  });
});
