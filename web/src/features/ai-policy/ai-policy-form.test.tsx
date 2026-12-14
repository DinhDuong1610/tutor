// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UpdateAiPolicyAnswer, UpdateAiPolicyInput } from "./actions";
import { AiPolicyForm } from "./ai-policy-form";
import type { AiPolicy } from "./status";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const UNCONFIGURED_POLICY: AiPolicy = {
  version: "UNCONFIGURED",
  enabled: false,
  provider: null,
  model: null,
  moneyCapVnd: null,
  spentVnd: 0,
  queuedJobs: 0,
  runningJobs: 0,
  classDayLimit: 5,
  tutorDayLimit: 20,
  queueLimit: 20,
  timeoutSeconds: 120,
};

const ENABLED_POLICY: AiPolicy = {
  version: "v3",
  enabled: true,
  provider: "openai",
  model: "gpt-5-mini",
  moneyCapVnd: 5000000,
  spentVnd: 250000,
  queuedJobs: 1,
  runningJobs: 1,
  classDayLimit: 5,
  tutorDayLimit: 20,
  queueLimit: 20,
  timeoutSeconds: 120,
};

afterEach(() => {
  cleanup();
  refresh.mockReset();
});

describe("AiPolicyForm (AD08)", () => {
  type Action = (input: UpdateAiPolicyInput, key: string) => Promise<UpdateAiPolicyAnswer>;

  it("never renders any API key or password input and blocks enabling without provider/model/cap >= 1", async () => {
    const action = vi.fn<Action>();
    const { container } = render(<AiPolicyForm policy={UNCONFIGURED_POLICY} etag='"1"' action={action} />);

    expect(container.querySelector('input[type="password"]')).toBeNull();
    expect(screen.queryByLabelText(/key|khóa bí mật|secret/i)).toBeNull();

    await userEvent.click(screen.getByRole("radio", { name: /^Bật AI sau khi lưu cấu hình hợp lệ/ }));
    await userEvent.type(screen.getByLabelText("Trần chi phí theo phiên bản chính sách (VND)"), "0");
    await userEvent.type(screen.getByLabelText("Lý do thay đổi cấu hình"), "Bật thử.");
    await userEvent.click(screen.getByRole("button", { name: "Lưu cấu hình AI" }));

    expect(await screen.findByText("Lỗi: Nhập nhà cung cấp AI trước khi bật AI.")).toBeTruthy();
    expect(screen.getByText("Lỗi: Nhập tên model AI trước khi bật AI.")).toBeTruthy();
    expect(screen.getByText("Lỗi: Trần chi phí phải là số nguyên dương từ 1 ₫ trở lên.")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });

  it("submits valid policy update with If-Match and refreshes on confirm", async () => {
    const updated: AiPolicy = {
      ...ENABLED_POLICY,
      version: "v4",
      spentVnd: 0,
    };
    const action = vi.fn<Action>().mockResolvedValue({ state: "confirmed", data: updated });

    render(<AiPolicyForm policy={UNCONFIGURED_POLICY} etag='"1"' action={action} />);

    await userEvent.click(screen.getByRole("radio", { name: /^Bật AI sau khi lưu cấu hình hợp lệ/ }));
    fireEvent.change(screen.getByLabelText("Nhà cung cấp AI"), { target: { value: "openai" } });
    fireEvent.change(screen.getByLabelText("Model AI"), { target: { value: "gpt-5-mini" } });
    fireEvent.change(screen.getByLabelText("Trần chi phí theo phiên bản chính sách (VND)"), {
      target: { value: "5000000" },
    });
    expect(screen.getByText(/Giá trị trần: 5\.000\.000 ₫/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Lý do thay đổi cấu hình"), {
      target: { value: "Duyệt ngân sách thí điểm." },
    });
    await userEvent.click(screen.getByRole("button", { name: "Lưu cấu hình AI" }));

    expect(await screen.findByText("Đã lưu cấu hình AI phiên bản v4 (đang bật).")).toBeTruthy();
    expect(action.mock.calls[0][0]).toEqual({
      etag: '"1"',
      enabled: true,
      provider: "openai",
      model: "gpt-5-mini",
      moneyCapVnd: 5000000,
      reason: "Duyệt ngân sách thí điểm.",
    });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("supports emergency disable when enabled, locks on 412 preserving inputs, and retries 5xx with same key", async () => {
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ state: "unknown" })
      .mockResolvedValueOnce({
        state: "confirmed",
        data: { ...ENABLED_POLICY, version: "v4", enabled: false },
      })
      .mockResolvedValueOnce({ state: "failed", title: "Bản cũ.", fields: {}, kind: "stale", code: "VERSION_CONFLICT" })
      .mockResolvedValueOnce({
        state: "confirmed",
        data: { ...ENABLED_POLICY, version: "v5", enabled: true, moneyCapVnd: 6000000 },
      });

    const view = render(<AiPolicyForm policy={ENABLED_POLICY} etag='"3"' action={action} />);

    // Emergency disable + unknown retry with same Idempotency-Key
    fireEvent.change(screen.getByLabelText("Lý do tắt AI khẩn cấp"), {
      target: { value: "Nhà cung cấp trả lỗi liên tục." },
    });
    await userEvent.click(screen.getByRole("button", { name: "Tắt AI ngay" }));
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Đã tắt AI ngay ở phiên bản chính sách v4.")).toBeTruthy();
    expect(action.mock.calls[1][1]).toBe(action.mock.calls[0][1]);
    expect(action.mock.calls[1][0]).toMatchObject({
      etag: '"3"',
      enabled: false,
      provider: "openai",
      model: "gpt-5-mini",
      moneyCapVnd: 5000000,
    });

    // Main form 412 stale lock & unlock on new ETag
    fireEvent.change(screen.getByLabelText("Trần chi phí theo phiên bản chính sách (VND)"), {
      target: { value: "6000000" },
    });
    fireEvent.change(screen.getByLabelText("Lý do thay đổi cấu hình"), {
      target: { value: "Nâng trần ngân sách." },
    });
    await userEvent.click(screen.getByRole("button", { name: "Lưu cấu hình AI" }));

    expect(await screen.findByText(/Dữ liệu đã thay đổi từ lúc bạn mở/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Lưu cấu hình AI" }) as HTMLButtonElement).disabled).toBe(true);

    view.rerender(<AiPolicyForm policy={{ ...ENABLED_POLICY, version: "v4" }} etag='"4"' action={action} />);
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Lưu cấu hình AI" }) as HTMLButtonElement).disabled).toBe(false),
    );
    expect((screen.getByLabelText("Lý do thay đổi cấu hình") as HTMLTextAreaElement).value).toBe("Nâng trần ngân sách.");
    await userEvent.click(screen.getByRole("button", { name: "Lưu cấu hình AI" }));
    expect(await screen.findByText("Đã lưu cấu hình AI phiên bản v5 (đang bật).")).toBeTruthy();
  });

  it("syncs defaults when policy updates while form is clean and shows reload action on 409 conflict", async () => {
    const action = vi.fn<Action>().mockResolvedValueOnce({
      state: "failed",
      title: "Conflict",
      fields: {},
      kind: "conflict",
      code: "IDEMPOTENCY_KEY_REUSED",
    });

    const view = render(<AiPolicyForm policy={ENABLED_POLICY} etag='"3"' action={action} />);
    expect((screen.getByRole("radio", { name: /Bật AI/ }) as HTMLInputElement).checked).toBe(true);

    // Clean form syncs to external policy updates (such as emergency disable refresh)
    view.rerender(<AiPolicyForm policy={{ ...ENABLED_POLICY, version: "v4", enabled: false }} etag='"4"' action={action} />);
    await waitFor(() => expect((screen.getByRole("radio", { name: /Tắt AI/ }) as HTMLInputElement).checked).toBe(true));

    await userEvent.type(screen.getByLabelText("Lý do thay đổi cấu hình"), "Thử xung đột khóa.");
    await userEvent.click(screen.getByRole("button", { name: "Lưu cấu hình AI" }));
    expect(await screen.findByText(/trùng khóa thao tác nhưng nội dung khác trước/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
    expect((screen.getByLabelText("Lý do thay đổi cấu hình") as HTMLTextAreaElement).value).toBe("Thử xung đột khóa.");
    expect(screen.queryByText(/GS08|spentVnd/)).toBeNull();
  });
});
