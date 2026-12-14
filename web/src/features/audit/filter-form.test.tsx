// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuditFilterForm } from "./filter-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

const CASE_ID = "11111111-1111-1111-1111-111111111111";
const ACTOR_ID = "22222222-2222-2222-2222-222222222222";

afterEach(() => {
  cleanup();
  push.mockReset();
});

describe("AuditFilterForm (AD10)", () => {
  it("AD10 preserves filters from links, including unknown types, until explicitly cleared", async () => {
    render(<AuditFilterForm filters={{ eventType: "FUTURE_EVENT", objectType: "FUTURE_OBJECT" }} />);
    expect((screen.getByRole("combobox", { name: "Loại thao tác" }) as HTMLSelectElement).value).toBe("FUTURE_EVENT");
    expect((screen.getByRole("combobox", { name: "Loại đối tượng" }) as HTMLSelectElement).value).toBe("FUTURE_OBJECT");
    await userEvent.click(screen.getByRole("button", { name: "Lọc nhật ký" }));
    expect(push).toHaveBeenLastCalledWith("/admin/audit?objectType=FUTURE_OBJECT&eventType=FUTURE_EVENT");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Loại thao tác" }), "");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Loại đối tượng" }), "");
    await userEvent.click(screen.getByRole("button", { name: "Lọc nhật ký" }));
    expect(push).toHaveBeenLastCalledWith("/admin/audit");
  });

  it("validates UUIDs and date range before navigating", async () => {
    render(<AuditFilterForm filters={{}} />);

    await userEvent.type(screen.getByLabelText("Mã đối tượng"), "bad-uuid");
    await userEvent.click(screen.getByRole("button", { name: "Lọc nhật ký" }));
    expect(await screen.findByText("Lỗi: Nhập mã đối tượng đúng định dạng UUID.")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText("Mã đối tượng"));
    fireEvent.change(screen.getByLabelText("Từ thời điểm (giờ Việt Nam)"), { target: { value: "2026-12-13T12:00" } });
    fireEvent.change(screen.getByLabelText("Đến thời điểm (giờ Việt Nam)"), { target: { value: "2026-12-13T10:00" } });
    await userEvent.click(screen.getByRole("button", { name: "Lọc nhật ký" }));
    expect(await screen.findByText("Lỗi: Thời điểm kết thúc không được trước thời điểm bắt đầu.")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("navigates with full listAuditEvents query parameters and shows clear link when active", async () => {
    render(<AuditFilterForm filters={{ objectId: CASE_ID }} />);
    expect(screen.getByRole("link", { name: "Xóa bộ lọc" }).getAttribute("href")).toBe("/admin/audit");

    await userEvent.type(screen.getByLabelText("Người thực hiện"), ACTOR_ID);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Loại thao tác" }), "ACCOUNT_LOCKED");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Loại đối tượng" }), "ACCOUNT");
    expect(screen.getByRole("option", { name: "Khóa tài khoản" }).getAttribute("value")).toBe("ACCOUNT_LOCKED");
    expect(screen.getByRole("option", { name: "Tài khoản" }).getAttribute("value")).toBe("ACCOUNT");
    await userEvent.type(screen.getByLabelText("Mã truy vết"), "trace-abc");
    fireEvent.change(screen.getByLabelText("Từ thời điểm (giờ Việt Nam)"), { target: { value: "2026-12-13T07:00" } });
    fireEvent.change(screen.getByLabelText("Đến thời điểm (giờ Việt Nam)"), { target: { value: "2026-12-13T15:00" } });
    await userEvent.click(screen.getByRole("button", { name: "Lọc nhật ký" }));

    expect(push).toHaveBeenCalledWith(
      `/admin/audit?actorId=${ACTOR_ID}&objectType=ACCOUNT&objectId=${CASE_ID}&eventType=ACCOUNT_LOCKED&traceId=trace-abc&from=${encodeURIComponent("2026-12-13T00:00:00.000Z")}&to=${encodeURIComponent("2026-12-13T08:00:00.000Z")}`,
    );
    expect(screen.queryByText(/\(objectId\)|\(actorId\)|\(eventType\)|\(objectType\)|\(traceId\)/)).toBeNull();
  });
});
