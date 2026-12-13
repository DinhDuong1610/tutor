// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EvaluationFilterForm } from "./filter-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  cleanup();
  push.mockReset();
});

describe("EvaluationFilterForm (AD02)", () => {
  it("validates date range before navigating", async () => {
    render(<EvaluationFilterForm filters={{}} />);

    fireEvent.change(screen.getByLabelText("Từ thời điểm (giờ Việt Nam)"), {
      target: { value: "2026-12-13T18:00" },
    });
    fireEvent.change(screen.getByLabelText("Đến thời điểm (giờ Việt Nam)"), {
      target: { value: "2026-12-13T10:00" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Xem chỉ số" }));

    expect(await screen.findByText("Lỗi: Thời điểm kết thúc phải từ thời điểm bắt đầu trở đi.")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("navigates with metric, funnelMode, and Vietnam-offset ISO timestamps and shows clear link", async () => {
    render(<EvaluationFilterForm filters={{ metric: "MATCH_FUNNEL" }} />);

    expect(screen.getByRole("link", { name: "Xóa bộ lọc" }).getAttribute("href")).toBe("/admin/overview");

    await userEvent.selectOptions(screen.getByLabelText("Chỉ số (metric)"), "PLAN_APPROVAL");
    await userEvent.selectOptions(screen.getByLabelText("Chế độ phễu (funnelMode)"), "S");
    fireEvent.change(screen.getByLabelText("Từ thời điểm (giờ Việt Nam)"), {
      target: { value: "2026-12-01T07:00" },
    });
    fireEvent.change(screen.getByLabelText("Đến thời điểm (giờ Việt Nam)"), {
      target: { value: "2026-12-13T17:00" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Xem chỉ số" }));

    expect(push).toHaveBeenCalledWith(
      "/admin/overview?metric=PLAN_APPROVAL&funnelMode=S&from=2026-12-01T00%3A00%3A00.000Z&to=2026-12-13T10%3A00%3A00.000Z",
    );
  });
});
