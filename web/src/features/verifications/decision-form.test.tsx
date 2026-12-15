// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertAccessibleControls, assertHeadingOrder } from "@/shared/test/a11y";
import type { DecisionAnswer, DecisionInput } from "./actions";
import { DecisionForm } from "./decision-form";
import {
  addMonthsIsoDate,
  formatIsoDateVi,
  parseIsoDate,
  toIsoDateString,
  todayVietnamIsoDate,
  type VerificationKind,
} from "./status";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

type Action = (input: DecisionInput, key: string) => Promise<DecisionAnswer>;

const VERIFICATION = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const VERSION = "7f3a9c21-1b2c-4d3e-8f4a-5b6c7d8e9f00";
const confirmed = (status: string, verifiedKinds?: VerificationKind[]): DecisionAnswer => ({
  state: "confirmed",
  data: { status, scope: "Toán 8, đại số", ...(verifiedKinds !== undefined ? { verifiedKinds } : {}) },
});
const STALE = "Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại.";

function relativeIsoDate(monthsOffset: number): string {
  const today = parseIsoDate(todayVietnamIsoDate())!;
  return toIsoDateString(addMonthsIsoDate(today, monthsOffset));
}

function expiryViOf(isoDate: string): string {
  return formatIsoDateVi(addMonthsIsoDate(parseIsoDate(isoDate)!, 12));
}

afterEach(() => {
  cleanup();
  refresh.mockReset();
});

function renderForm(action: Action, etag = '"3"') {
  const props = { verificationId: VERIFICATION, profileVersionId: VERSION, scope: "Toán 8, đại số", action };
  const view = render(<DecisionForm {...props} etag={etag} />);
  return { rerender: (next: string) => view.rerender(<DecisionForm {...props} etag={next} />) };
}

const CONTACT = "Mô tả không chứa thông tin liên hệ (số điện thoại, email, mạng xã hội)";
const CONTACT_FOUND =
  "Lỗi: Chỉ xác minh khi mô tả không có thông tin liên hệ. Có liên hệ thì chọn Yêu cầu bổ sung và ghi lý do.";

/** Picks the result; for "Xác minh" the verifier has checked the description first (#210). */
async function decide(result: string, reason = "Bằng tốt nghiệp sư phạm Toán khớp phạm vi.") {
  if (result === "Xác minh") await userEvent.click(screen.getByRole("checkbox", { name: CONTACT }));
  await userEvent.click(screen.getByRole("radio", { name: new RegExp(`^${result}`) }));
  await userEvent.type(screen.getByLabelText("Lý do"), reason);
  await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));
}

describe("AD04 decision form", () => {
  it("checks the result and the reason before calling the server", async () => {
    const action = vi.fn<Action>();
    renderForm(action);

    await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));

    expect(await screen.findByText("Lỗi: Chọn một kết quả.")).toBeTruthy();
    expect(screen.getByText("Lỗi: Nhập lý do (1–2.000 ký tự).")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });

  it("records a decision against the ETag on screen and says where the record went", async () => {
    const action = vi.fn<Action>().mockResolvedValue(confirmed("VERIFIED"));
    renderForm(action);
    // The scope asked for is filled in, as the frame shows.
    expect((screen.getByLabelText("Phạm vi đã kiểm") as HTMLInputElement).value).toBe("Toán 8, đại số");

    await decide("Xác minh");

    expect(
      await screen.findByText("Đã ghi kết quả: Xác minh, phạm vi Toán 8, đại số. Hồ sơ đã rời hàng chờ của bạn."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Về hàng chờ" }).getAttribute("href")).toBe("/admin/verifications");
    expect(action.mock.calls[0][0]).toEqual({
      verificationId: VERIFICATION,
      profileVersionId: VERSION,
      etag: '"3"',
      result: "VERIFIED",
      scope: "Toán 8, đại số",
      reason: "Bằng tốt nghiệp sư phạm Toán khớp phạm vi.",
    });
    expect(action.mock.calls[0][1]).toMatch(/^[0-9a-f]{32}$/);
  });

  it("warns that the tutor reads the reason only for the results the tutor sees (Đính, #68)", async () => {
    renderForm(vi.fn<Action>());
    const note = "Gia sư sẽ đọc nguyên văn lý do này. Không ghi ghi chú nội bộ.";
    expect(screen.queryByText(note, { exact: false })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: /^Yêu cầu bổ sung/ }));
    expect(screen.getByText(note, { exact: false })).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: /^Từ chối/ }));
    expect(screen.getByText(note, { exact: false })).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: /^Xác minh/ }));
    expect(screen.queryByText(note, { exact: false })).toBeNull();
  });

  it("after a 412 it stays locked, keeps what was typed, and opens only with a new revision (INV-23)", async () => {
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ state: "failed", title: "Dữ liệu đã thay đổi.", fields: {}, kind: "stale", code: "VERSION_CONFLICT" })
      .mockResolvedValueOnce(confirmed("NEEDS_INFO"));
    const { rerender } = renderForm(action);

    await decide("Yêu cầu bổ sung", "Cần ảnh bằng rõ hơn.");
    expect(await screen.findByText(STALE)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Ghi kết quả" }) as HTMLButtonElement).disabled).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Tải lại" }));
    expect(refresh).toHaveBeenCalledTimes(1);
    // A reload that brought nothing new (the same ETag) keeps the lock.
    rerender('"3"');
    expect((screen.getByRole("button", { name: "Ghi kết quả" }) as HTMLButtonElement).disabled).toBe(true);

    rerender('"4"');
    await waitFor(() => expect((screen.getByRole("button", { name: "Ghi kết quả" }) as HTMLButtonElement).disabled).toBe(false));
    expect((screen.getByLabelText("Lý do") as HTMLTextAreaElement).value).toBe("Cần ảnh bằng rõ hơn.");
    await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));

    expect(
      await screen.findByText(
        "Đã ghi kết quả: Yêu cầu bổ sung, phạm vi Toán 8, đại số. Hồ sơ vẫn ở hàng chờ cho tới khi gia sư gửi thêm.",
      ),
    ).toBeTruthy();
    expect(action.mock.calls[1][0].etag).toBe('"4"');
    expect(action.mock.calls[1][1]).not.toBe(action.mock.calls[0][1]);
  });

  it("a superseded version shows the server's approved sentence and stays locked", async () => {
    const superseded = "Hồ sơ đã có phiên bản mới trong lúc bạn xem. Kết quả chưa được ghi. Tải lại để thẩm định đúng phiên bản.";
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ state: "failed", title: superseded, fields: {}, kind: "conflict", code: "VERIFICATION_SUPERSEDED" });
    renderForm(action);

    await decide("Xác minh");

    expect(await screen.findByText(superseded)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Ghi kết quả" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("self-review and other refusals show the server's sentence; field errors go to their fields", async () => {
    const self = "Bạn không thể thẩm định hồ sơ của chính mình. Hồ sơ này cần người xác minh khác.";
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ state: "failed", title: self, fields: {}, kind: "forbidden", code: "SELF_REVIEW_FORBIDDEN" })
      .mockResolvedValueOnce({ state: "failed", title: "Dữ liệu chưa hợp lệ.", fields: { scope: "Không dùng từ “đảm bảo”." }, kind: "invalid" });
    renderForm(action);

    await decide("Xác minh");
    expect(await screen.findByText(self)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));
    expect(await screen.findByText("Lỗi: Không dùng từ “đảm bảo”.")).toBeTruthy();
    expect(screen.getByText("Vui lòng sửa các ô được đánh dấu rồi gửi lại.")).toBeTruthy();
  });

  it("after an unknown outcome the recorded line names what was sent, even if the choice changed (Codex, #291)", async () => {
    const action = vi.fn<Action>().mockResolvedValueOnce({ state: "unknown" }).mockResolvedValueOnce(confirmed("VERIFIED"));
    renderForm(action);

    await decide("Xác minh");
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: /^Từ chối/ }));
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    expect(
      await screen.findByText("Đã ghi kết quả: Xác minh, phạm vi Toán 8, đại số. Hồ sơ đã rời hàng chờ của bạn."),
    ).toBeTruthy();
    expect(action.mock.calls[1][0].result).toBe("VERIFIED");
  });

  it("an unknown outcome retries with the same key and blocks a second decision meanwhile (INV-20)", async () => {
    const action = vi.fn<Action>().mockResolvedValueOnce({ state: "unknown" }).mockResolvedValueOnce(confirmed("REJECTED"));
    renderForm(action);

    await decide("Từ chối", "Minh chứng không khớp tên.");
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Ghi kết quả" }) as HTMLButtonElement).disabled).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    expect(await screen.findByText(/Đã ghi kết quả: Từ chối/)).toBeTruthy();
    expect(action.mock.calls[1][1]).toBe(action.mock.calls[0][1]);
  });

  describe("the description holds no contact before a class (BR07, #210)", () => {
    it("refuses to verify until the verifier has checked the description, and sends nothing", async () => {
      const action = vi.fn<Action>();
      renderForm(action);

      await userEvent.click(screen.getByRole("radio", { name: /^Xác minh/ }));
      await userEvent.type(screen.getByLabelText("Lý do"), "Bằng khớp phạm vi.");
      await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));

      expect(await screen.findByText(CONTACT_FOUND)).toBeTruthy();
      expect(screen.getByRole("checkbox", { name: CONTACT }).getAttribute("aria-invalid")).toBe("true");
      expect(action).not.toHaveBeenCalled();
    });

    it("asks for more information without the check, which never reaches the server", async () => {
      const action = vi.fn<Action>().mockResolvedValue(confirmed("PENDING"));
      renderForm(action);

      await decide("Yêu cầu bổ sung", "Mô tả có số điện thoại, xin bỏ đi.");

      await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(CONTACT_FOUND)).toBeNull();
      expect(action.mock.calls[0][0]).not.toHaveProperty("descriptionChecked");
    });

    it("sends only the contract fields once the check is ticked", async () => {
      const action = vi.fn<Action>().mockResolvedValue(confirmed("VERIFIED"));
      renderForm(action);

      await decide("Xác minh");

      await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
      expect(Object.keys(action.mock.calls[0][0]).sort()).toEqual(
        ["etag", "profileVersionId", "reason", "result", "scope", "verificationId"],
      );
    });
  });

  describe("structured verification kinds and criminal record issue date (CR-017)", () => {
    it("shows verifiedKinds checkboxes only when Xác minh is selected", async () => {
      renderForm(vi.fn<Action>());

      expect(screen.queryByText("Đã kiểm (chọn khi xác minh)")).toBeNull();

      await userEvent.click(screen.getByRole("radio", { name: /^Xác minh/ }));
      expect(screen.getByText("Đã kiểm (chọn khi xác minh)")).toBeTruthy();
      expect(screen.getByRole("checkbox", { name: "Bằng cấp" })).toBeTruthy();
      expect(screen.getByRole("checkbox", { name: "Kinh nghiệm" })).toBeTruthy();
      expect(screen.getByRole("checkbox", { name: "Lý lịch tư pháp" })).toBeTruthy();

      await userEvent.click(screen.getByRole("radio", { name: /^Yêu cầu bổ sung/ }));
      expect(screen.queryByText("Đã kiểm (chọn khi xác minh)")).toBeNull();

      await userEvent.click(screen.getByRole("radio", { name: /^Từ chối/ }));
      expect(screen.queryByText("Đã kiểm (chọn khi xác minh)")).toBeNull();
    });

    it("reveals issue date, 12-month expiry preview and no-storage notice when Lý lịch tư pháp is checked", async () => {
      const { container } = render(
        <DecisionForm
          verificationId={VERIFICATION}
          profileVersionId={VERSION}
          scope="Toán 8, đại số"
          etag='"3"'
          action={vi.fn<Action>()}
        />,
      );

      await userEvent.click(screen.getByRole("radio", { name: /^Xác minh/ }));
      expect(screen.queryByLabelText("Ngày cấp phiếu lý lịch tư pháp")).toBeNull();
      expect(screen.queryByText("Không lưu bản phiếu")).toBeNull();

      await userEvent.click(screen.getByRole("checkbox", { name: "Lý lịch tư pháp" }));
      const dateInput = screen.getByLabelText("Ngày cấp phiếu lý lịch tư pháp") as HTMLInputElement;
      expect(screen.getByText("Bắt buộc khi chọn Lý lịch tư pháp. Phiếu có giá trị 12 tháng từ ngày cấp.")).toBeTruthy();
      expect(screen.getByText("Không lưu bản phiếu")).toBeTruthy();
      expect(
        screen.getByText("Hệ thống chỉ ghi đã xác minh và ngày cấp. Bản phiếu không được tải lên hay lưu lại."),
      ).toBeTruthy();
      assertAccessibleControls(container);

      fireEvent.change(dateInput, { target: { value: "2026-09-05" } });
      expect(
        screen.getByText("Bắt buộc khi chọn Lý lịch tư pháp. Phiếu có giá trị 12 tháng từ ngày cấp (đến 05/09/2027)."),
      ).toBeTruthy();

      await userEvent.click(screen.getByRole("checkbox", { name: "Lý lịch tư pháp" }));
      expect(screen.queryByLabelText("Ngày cấp phiếu lý lịch tư pháp")).toBeNull();
      expect(screen.queryByText("Không lưu bản phiếu")).toBeNull();
    });

    it("rejects missing, future, and >12-month criminal record issue dates without calling server", async () => {
      const action = vi.fn<Action>();
      renderForm(action);

      await userEvent.click(screen.getByRole("checkbox", { name: CONTACT }));
      await userEvent.click(screen.getByRole("radio", { name: /^Xác minh/ }));
      await userEvent.click(screen.getByRole("checkbox", { name: "Lý lịch tư pháp" }));
      await userEvent.type(screen.getByLabelText("Lý do"), "Đã kiểm tra minh chứng.");

      // Missing date
      await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));
      expect(await screen.findByText("Lỗi: Nhập ngày cấp phiếu lý lịch tư pháp.")).toBeTruthy();
      expect(action).not.toHaveBeenCalled();

      // Future date
      const dateInput = screen.getByLabelText("Ngày cấp phiếu lý lịch tư pháp");
      fireEvent.change(dateInput, { target: { value: relativeIsoDate(1) } });
      await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));
      expect(await screen.findByText("Lỗi: Ngày cấp phiếu lý lịch tư pháp không thể ở tương lai.")).toBeTruthy();
      expect(action).not.toHaveBeenCalled();

      // Over 12 months (exact 12-month anniversary is expired)
      const expired = relativeIsoDate(-12);
      fireEvent.change(dateInput, { target: { value: expired } });
      await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));
      expect(
        await screen.findByText(
          `Lỗi: Phiếu lý lịch tư pháp đã quá 12 tháng kể từ ngày cấp (hết hạn ${expiryViOf(expired)}).`,
        ),
      ).toBeTruthy();
      expect(action).not.toHaveBeenCalled();
    });

    it("submits verifiedKinds + criminalRecordIssuedOn and renders VerificationRecord.verifiedKinds on confirm", async () => {
      const validIssuedOn = relativeIsoDate(-3);
      const action = vi.fn<Action>().mockResolvedValue(confirmed("VERIFIED", ["DEGREE", "EXPERIENCE", "CRIMINAL_RECORD"]));
      const { container } = render(
        <main>
          <h1>Thẩm định hồ sơ</h1>
          <DecisionForm
            verificationId={VERIFICATION}
            profileVersionId={VERSION}
            scope="Toán 8, đại số"
            etag='"3"'
            action={action}
          />
        </main>,
      );

      await userEvent.click(screen.getByRole("checkbox", { name: CONTACT }));
      await userEvent.click(screen.getByRole("radio", { name: /^Xác minh/ }));
      await userEvent.click(screen.getByRole("checkbox", { name: "Lý lịch tư pháp" }));
      await userEvent.click(screen.getByRole("checkbox", { name: "Bằng cấp" }));
      await userEvent.click(screen.getByRole("checkbox", { name: "Kinh nghiệm" }));
      fireEvent.change(screen.getByLabelText("Ngày cấp phiếu lý lịch tư pháp"), { target: { value: validIssuedOn } });
      await userEvent.type(screen.getByLabelText("Lý do"), "Đủ bằng cấp, kinh nghiệm và phiếu lý lịch hợp lệ.");
      await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));

      expect(
        await screen.findByText("Đã ghi kết quả: Xác minh, phạm vi Toán 8, đại số. Hồ sơ đã rời hàng chờ của bạn."),
      ).toBeTruthy();
      expect(screen.getByText("Đã kiểm")).toBeTruthy();
      expect(screen.getByText("Bằng cấp")).toBeTruthy();
      expect(screen.getByText("Kinh nghiệm")).toBeTruthy();
      expect(screen.getByText("Lý lịch tư pháp")).toBeTruthy();
      assertHeadingOrder(container);
      assertAccessibleControls(container);

      expect(action.mock.calls[0][0]).toEqual({
        verificationId: VERIFICATION,
        profileVersionId: VERSION,
        etag: '"3"',
        result: "VERIFIED",
        scope: "Toán 8, đại số",
        reason: "Đủ bằng cấp, kinh nghiệm và phiếu lý lịch hợp lệ.",
        verifiedKinds: ["DEGREE", "EXPERIENCE", "CRIMINAL_RECORD"],
        criminalRecordIssuedOn: validIssuedOn,
      });
    });

    it("maps server field errors onto verifiedKinds and criminalRecordIssuedOn", async () => {
      const validIssuedOn = relativeIsoDate(-2);
      const action = vi.fn<Action>().mockResolvedValue({
        state: "failed",
        title: "Dữ liệu chưa hợp lệ.",
        fields: {
          verifiedKinds: "Chọn loại xác minh hợp lệ.",
          criminalRecordIssuedOn: "Ngày cấp lý lịch không thể ở tương lai.",
        },
        kind: "invalid",
      });
      renderForm(action);

      await userEvent.click(screen.getByRole("checkbox", { name: CONTACT }));
      await userEvent.click(screen.getByRole("radio", { name: /^Xác minh/ }));
      await userEvent.click(screen.getByRole("checkbox", { name: "Lý lịch tư pháp" }));
      fireEvent.change(screen.getByLabelText("Ngày cấp phiếu lý lịch tư pháp"), { target: { value: validIssuedOn } });
      await userEvent.type(screen.getByLabelText("Lý do"), "Đủ hồ sơ.");
      await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));

      expect(await screen.findByText("Lỗi: Chọn loại xác minh hợp lệ.")).toBeTruthy();
      expect(screen.getByText("Lỗi: Ngày cấp lý lịch không thể ở tương lai.")).toBeTruthy();
    });

    it("omits verifiedKinds and criminalRecordIssuedOn when switching from Xác minh to Yêu cầu bổ sung", async () => {
      const action = vi.fn<Action>().mockResolvedValue(confirmed("PENDING"));
      renderForm(action);

      await userEvent.click(screen.getByRole("radio", { name: /^Xác minh/ }));
      await userEvent.click(screen.getByRole("checkbox", { name: "Lý lịch tư pháp" }));
      fireEvent.change(screen.getByLabelText("Ngày cấp phiếu lý lịch tư pháp"), { target: { value: "2020-01-01" } });

      await userEvent.click(screen.getByRole("radio", { name: /^Yêu cầu bổ sung/ }));
      await userEvent.type(screen.getByLabelText("Lý do"), "Cần bổ sung ảnh rõ hơn.");
      await userEvent.click(screen.getByRole("button", { name: "Ghi kết quả" }));

      await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
      expect(action.mock.calls[0][0]).toEqual({
        verificationId: VERIFICATION,
        profileVersionId: VERSION,
        etag: '"3"',
        result: "NEEDS_INFO",
        scope: "Toán 8, đại số",
        reason: "Cần bổ sung ảnh rõ hơn.",
      });
    });
  });
});
