import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import { StyleSheet } from "react-native";
import { spacing } from "@/shared/ui/theme";
import type { Offer } from "../api";
import { ReceivedOfferScreen } from "./ReceivedOfferScreen";
import { ReceivedOffersScreen } from "./ReceivedOffersScreen";

// Fake offers and texts only (AGENTS.md).
const NOW = () => new Date("2026-11-18T11:00:00Z");
const GOAL = "Toán 8, hằng đẳng thức và phân thức";
const TUTOR = "7b3c0f9e-8ab7-40ed-9a09-2d7f6c8b5e01";
const CLASS_ID = "5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f";
const SCHEDULE = ["2026-11-18", "2026-11-23", "2026-11-25", "2026-11-30", "2026-12-02", "2026-12-07", "2026-12-09", "2026-12-14"].map(
  (day) => ({ start: new Date(`${day}T18:00:00+07:00`).toISOString(), end: new Date(`${day}T19:30:00+07:00`).toISOString() }),
);

let seq = 0;
function offer(extra: Partial<Offer> = {}): Offer {
  seq += 1;
  return {
    id: `1d2e3f4a-5b6c-4d7e-8f9a-0b1c2d3e4f${String(seq).padStart(2, "0")}`,
    needId: "3d9e6b5a-4c73-4caf-9c65-8f3b2e4d1a32",
    needVersionId: "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43",
    revision: 1,
    state: "PENDING",
    tutorId: TUTOR,
    goalSnapshot: GOAL,
    durationMinutes: 90,
    frequencyPer7Days: 2,
    cycleStartDate: "2026-11-18",
    rateVnd60: 250000,
    priceVndSession: 375000,
    schedule: SCHEDULE,
    sentAt: "2026-11-18T02:15:00Z",
    expiresAt: "2026-11-20T11:00:00Z",
    reasonCode: null,
    classId: null,
    ...extra,
  };
}

const withEtag = (body: unknown, revision: number) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json", ETag: `"${revision}"` } });

const klass = {
  id: CLASS_ID,
  studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
  studentDisplayName: "Minh An",
  tutorId: TUTOR,
  revision: 1,
  state: "WAITING",
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "6d7e8f9a-0b1c-4d2e-8f3a-4b5c6d7e8f9a",
  goal: GOAL,
};

const press = (name: string) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const pressInSheet = (name: string) =>
  act(async () => {
    const buttons = screen.getAllByRole("button", { name });
    fireEvent.press(buttons[buttons.length - 1]);
  });

async function renderList() {
  const handlers = { onBack: jest.fn(), onOpenOffer: jest.fn(), onOpenClass: jest.fn() };
  await renderScreen(<ReceivedOffersScreen {...handlers} now={NOW} />, { session: fakeSession("TUTOR") });
  return handlers;
}

async function renderDetail(offerId: string) {
  const handlers = { onBack: jest.fn(), onOpenClass: jest.fn(), onOffers: jest.fn() };
  await renderScreen(<ReceivedOfferScreen offerId={offerId} {...handlers} now={NOW} />, { session: fakeSession("TUTOR") });
  return handlers;
}

describe("GS05 Danh sách đề nghị", () => {
  let api: ReturnType<typeof mockApi>;
  afterEach(() => api.restore());

  it("lists the received offers, waiting first, each with its label, terms and line", async () => {
    const pending = offer();
    const accepted = offer({ state: "ACCEPTED", classId: CLASS_ID, revision: 2, sentAt: "2026-11-17T02:00:00Z" });
    const rejected = offer({ state: "REJECTED", reasonCode: "NOT_AVAILABLE", revision: 2, sentAt: "2026-11-16T02:00:00Z" });
    const expired = offer({ state: "EXPIRED", reasonCode: "OFFER_EXPIRED", expiresAt: "2026-11-15T11:00:00Z", sentAt: "2026-11-13T02:00:00Z" });
    api = mockApi({ "GET /me/offers": () => json(200, { items: [expired, rejected, accepted, pending], nextCursor: null }) });
    const { onOpenOffer, onOpenClass } = await renderList();

    expect(await screen.findByText("Đang chờ bạn trả lời")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Đề nghị nhận lớp" })).toBeTruthy();
    for (const text of [
      "Đề nghị đang chờ lên đầu. Đề nghị chưa giữ chỗ trong lịch của bạn cho tới khi bạn chấp nhận và lớp được chốt.",
      "Hết hạn lúc 18:00 20/11/2026 (còn 48 giờ).",
      "Đã chốt lớp",
      "Bạn đã từ chối",
      "Lý do bạn chọn: không còn rảnh các giờ này.",
      "Đã hết hạn",
      "Hết hạn lúc 18:00 15/11/2026, bạn chưa trả lời.",
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getAllByText("8 buổi, 90 phút, 375.000 ₫ / buổi")).toHaveLength(4);
    // Waiting first: its "Xem đề nghị" is the first one.
    await act(async () => fireEvent.press(screen.getAllByRole("button", { name: `Xem đề nghị: ${GOAL}` })[0]));
    expect(onOpenOffer).toHaveBeenCalledWith(pending.id);
    await press("Xem lớp của đề nghị này");
    expect(onOpenClass).toHaveBeenCalledWith(CLASS_ID);
    // No child's name anywhere before the class is set (OP-25): the offer has none to show.
    expect(screen.queryByText(/Minh An/)).toBeNull();
  });

  it("says where offers will appear when there is none", async () => {
    api = mockApi({ "GET /me/offers": () => json(200, { items: [], nextCursor: null }) });
    await renderList();
    expect(await screen.findByText("Chưa có đề nghị nào. Đề nghị từ phụ huynh sẽ hiện ở đây và trong Thông báo.")).toBeTruthy();
  });

  it("reads every page before showing the list", async () => {
    const first = offer({ state: "EXPIRED", reasonCode: "OFFER_EXPIRED" });
    const second = offer();
    api = mockApi({
      "GET /me/offers": (request) =>
        new URL(request.url).searchParams.get("cursor") === "next"
          ? json(200, { items: [second], nextCursor: null })
          : json(200, { items: [first], nextCursor: "next" }),
    });
    await renderList();
    expect(await screen.findByText("Đang chờ bạn trả lời")).toBeTruthy();
    expect(screen.getByText("Đã hết hạn")).toBeTruthy();
  });

  it("a failed read offers a retry", async () => {
    api = mockApi({ "GET /me/offers": () => problem(500, "INTERNAL", "Lỗi máy chủ.") });
    await renderList();
    expect(await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.", {}, { timeout: 10_000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
  });
});

describe("GS05 Chi tiết đề nghị", () => {
  let api: ReturnType<typeof mockApi>;
  afterEach(() => api.restore());

  it("U2f keeps the final notice reachable as the action footer grows", async () => {
    const pending = offer();
    api = mockApi({ "GET /offers/{offerId}": () => withEtag(pending, 1) });
    await renderDetail(pending.id);
    await screen.findByText("Đang chờ bạn trả lời");
    let footer = screen.getByRole("button", { name: "Chấp nhận và chốt lớp" }).parent;
    while (footer && !StyleSheet.flatten(footer.props.style)?.borderTopWidth) footer = footer.parent;
    for (const height of [130, 230]) {
      await act(async () => fireEvent(footer!, "layout", { nativeEvent: { layout: { height } } }));
      expect(screen.getByTestId("received-offer-scroll").props.contentContainerStyle).toEqual(expect.arrayContaining([expect.objectContaining({ paddingBottom: height + spacing.lg })]));
    }
    expect(api.requests.some((request) => request.method === "POST")).toBe(false);
  });

  it("shows the waiting offer as sent, and accepts it unchanged against its ETag after asking", async () => {
    const pending = offer();
    api = mockApi({
      "GET /offers/{offerId}": () => withEtag(pending, 1),
      "POST /offers/{offerId}/accept": () => json(201, klass),
    });
    const { onOpenClass, onOffers } = await renderDetail(pending.id);

    expect(await screen.findByText("Đang chờ bạn trả lời")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Chi tiết đề nghị lớp" })).toBeTruthy();
    for (const text of [
      "Phụ huynh gửi lúc 09:15 18/11/2026",
      "Hạn phản hồi: 18:00 20/11/2026 (còn 48 giờ). Sau giờ này đề nghị tự hết hạn.",
      "375.000 ₫",
      "Chu kỳ",
      "8 buổi · 90p",
      "Học phí",
      "Tổng dự kiến",
      "3.000.000 ₫",
      "8 buổi, Thứ 4 và Thứ 2, 18:00–19:30, từ 18/11 đến 14/12/2026",
      "Vòng nét đứt: buổi trong đề nghị, chưa chốt, chưa giữ chỗ.",
      "Tên học sinh được ẩn cho đến khi bạn chấp nhận và lớp được chốt.",
      `“${GOAL}”`,
      "Chấp nhận là đồng ý nguyên bản các điều kiện và toàn bộ buổi học. Muốn đổi giờ hay học phí, hãy từ chối; phụ huynh có thể gửi đề nghị mới.",
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByRole("image", { name: "còn 48 giờ phản hồi" })).toBeOnTheScreen();
    expect(screen.queryByText("Còn 48h")).toBeNull();
    let footer = screen.getByRole("button", { name: "Chấp nhận và chốt lớp" }).parent;
    while (footer && !StyleSheet.flatten(footer.props.style)?.borderTopWidth) footer = footer.parent;
    expect(footer).toHaveStyle({ marginHorizontal: -spacing.md, borderTopLeftRadius: 0, borderTopRightRadius: 0 });
    // No counter-proposal (UC06).
    expect(screen.queryByText(/đề xuất thay đổi/i)).toBeNull();

    await press("Chấp nhận và chốt lớp");
    expect(screen.getByRole("header", { name: "Chấp nhận đề nghị này?" })).toBeTruthy();
    expect(
      screen.getByText(
        "Bạn đồng ý dạy đủ 8 buổi theo đúng giờ và học phí trên. Lớp chỉ được chốt khi hệ thống đặt được toàn bộ buổi; nếu có buổi trùng lịch, sẽ không buổi nào được đặt.",
      ),
    ).toBeTruthy();
    await pressInSheet("Chấp nhận đề nghị");

    const post = api.requests.find((r) => r.method === "POST");
    expect(post && new URL(post.url).pathname).toBe(`/api/v1/offers/${pending.id}/accept`);
    expect(post?.headers.get("If-Match")).toBe('"1"');
    expect(post?.headers.get("Idempotency-Key")).toBeTruthy();
    expect(await post?.json()).toEqual({ acceptUnchangedTerms: true });

    expect(await screen.findByText("Đã nhận lớp. Đủ 8 buổi đã được đặt vào lịch của bạn.")).toBeTruthy();
    expect(screen.getByText("Chấm đặc: buổi đã chốt.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Từ chối" })).toBeNull();
    await press("Xem lớp");
    expect(onOpenClass).toHaveBeenCalledWith(CLASS_ID);
    await press("Về danh sách đề nghị");
    expect(onOffers).toHaveBeenCalledTimes(1);
  });

  it("a schedule conflict books nothing and says so without a date the server does not give (Đính, #72)", async () => {
    const pending = offer();
    api = mockApi({
      "GET /offers/{offerId}": () => withEtag(pending, 1),
      "POST /offers/{offerId}/accept": () =>
        problem(409, "SCHEDULE_CONFLICT", "Lịch của một buổi không còn phù hợp. Chưa có lớp nào được tạo."),
    });
    await renderDetail(pending.id);
    await screen.findByText("Đang chờ bạn trả lời");
    await press("Chấp nhận và chốt lớp");
    await pressInSheet("Chấp nhận đề nghị");

    expect(
      await screen.findByText(
        "Chưa nhận được lớp: có buổi trùng lịch. Không buổi nào được đặt. Phụ huynh có thể gửi đề nghị mới với lịch khác.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Đã nhận lớp/)).toBeNull();
    // The offer is still waiting: the tutor can still reject it.
    expect(screen.getByRole("button", { name: "Từ chối" })).toBeEnabled();
  });

  it("rejects with the chosen reason code only, against the ETag", async () => {
    const pending = offer();
    let stored = pending;
    api = mockApi({
      "GET /offers/{offerId}": () => withEtag(stored, stored.revision),
      "POST /offers/{offerId}/reject": () => {
        stored = { ...pending, state: "REJECTED", reasonCode: "DECLINED", revision: 2 };
        return json(200, stored);
      },
    });
    await renderDetail(pending.id);
    await screen.findByText("Đang chờ bạn trả lời");
    await press("Từ chối");
    expect(screen.getByRole("header", { name: "Từ chối đề nghị" })).toBeTruthy();
    expect(screen.getByText("Phụ huynh sẽ thấy lý do bạn chọn.")).toBeTruthy();
    // The note for the parent stays hidden until #231 (Đính, #72).
    expect(screen.queryByText(/Ghi chú cho phụ huynh/)).toBeNull();
    // Nothing is chosen for the tutor.
    expect(screen.getByRole("button", { name: "Từ chối đề nghị" })).toBeDisabled();
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Không nhận lớp này" })));
    expect(screen.getByRole("radio", { name: "Không nhận lớp này" })).toBeChecked();
    await pressInSheet("Từ chối đề nghị");

    const post = api.requests.find((r) => r.method === "POST");
    expect(post && new URL(post.url).pathname).toBe(`/api/v1/offers/${pending.id}/reject`);
    expect(post?.headers.get("If-Match")).toBe('"1"');
    expect(await post?.json()).toEqual({ reasonCode: "DECLINED" });
    expect(await screen.findByText("Đã từ chối đề nghị. Phụ huynh sẽ thấy lý do bạn chọn.")).toBeTruthy();
    expect(await screen.findByText("Lý do bạn chọn: không nhận lớp này.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Chấp nhận và chốt lớp" })).toBeNull();
  });

  it("an offer that ended meanwhile (409 SCOPE_CHANGED) is read again and shown as it is now", async () => {
    let stored = offer();
    api = mockApi({
      "GET /offers/{offerId}": () => withEtag(stored, stored.revision),
      "POST /offers/{offerId}/accept": () => {
        stored = { ...stored, state: "CANCELLED", reasonCode: "NEED_CLOSED", revision: 2 };
        return problem(409, "SCOPE_CHANGED", "Điều kiện của đề nghị đã thay đổi. Chưa có lớp nào được tạo.");
      },
    });
    const { onOffers } = await renderDetail(stored.id);
    await screen.findByText("Đang chờ bạn trả lời");
    await press("Chấp nhận và chốt lớp");
    await pressInSheet("Chấp nhận đề nghị");

    expect(await screen.findByText("Đã kết thúc vì phụ huynh đã chốt lớp với gia sư khác.")).toBeTruthy();
    expect(screen.getByText("Điều kiện của đề nghị đã thay đổi. Chưa có lớp nào được tạo.")).toBeTruthy();
    expect(screen.getByText("Đã kết thúc")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Chấp nhận và chốt lớp" })).toBeNull();
    await press("Về danh sách đề nghị");
    expect(onOffers).toHaveBeenCalledTimes(1);
  });

  it("a stale ETag (412) reloads before another answer can be sent (INV-23)", async () => {
    let calls = 0;
    const pending = offer();
    api = mockApi({
      "GET /offers/{offerId}": () => withEtag(pending, 1),
      "POST /offers/{offerId}/accept": () => {
        calls += 1;
        return problem(412, "VERSION_CONFLICT", "Dữ liệu đã thay đổi.");
      },
    });
    await renderDetail(pending.id);
    await screen.findByText("Đang chờ bạn trả lời");
    await press("Chấp nhận và chốt lớp");
    await pressInSheet("Chấp nhận đề nghị");

    expect(
      await screen.findByText("Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Chấp nhận và chốt lớp" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Từ chối" })).toBeDisabled();
    expect(calls).toBe(1);
    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Chấp nhận và chốt lớp" })).toBeEnabled());
  });

  it("a reload that fails after a 412 keeps both answers locked until a new revision arrives (INV-23)", async () => {
    let reads = 0;
    let failing = false;
    const pending = offer();
    api = mockApi({
      "GET /offers/{offerId}": () => {
        reads += 1;
        return failing ? problem(503, "SERVICE_BUSY", "Dịch vụ tạm gián đoạn.") : withEtag({ ...pending, revision: reads }, reads);
      },
      "POST /offers/{offerId}/accept": () => problem(412, "VERSION_CONFLICT", "Dữ liệu đã thay đổi."),
    });
    await renderDetail(pending.id);
    await screen.findByText("Đang chờ bạn trả lời");
    await press("Chấp nhận và chốt lớp");
    await pressInSheet("Chấp nhận đề nghị");
    await screen.findByText("Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại.");

    failing = true;
    await press("Tải lại");
    expect(
      await screen.findByText("Không cập nhật được. Đang hiển thị dữ liệu đã tải trước đó.", {}, { timeout: 20_000 }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Chấp nhận và chốt lớp" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Từ chối" })).toBeDisabled();

    failing = false;
    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Chấp nhận và chốt lớp" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Từ chối" })).toBeEnabled();
  }, 40_000);

  it("an unknown outcome retries the accept with the same key, and only then says the class is set (INV-20)", async () => {
    let calls = 0;
    const pending = offer();
    api = mockApi({
      "GET /offers/{offerId}": () => withEtag(pending, 1),
      "POST /offers/{offerId}/accept": () => (++calls === 1 ? problem(503, "UNAVAILABLE", "Dịch vụ tạm gián đoạn.") : json(201, klass)),
    });
    await renderDetail(pending.id);
    await screen.findByText("Đang chờ bạn trả lời");
    await press("Chấp nhận và chốt lớp");
    await pressInSheet("Chấp nhận đề nghị");

    expect(
      await screen.findByText("Chưa rõ kết quả. Yêu cầu có thể đã được ghi nhận. Thử lại sẽ không tạo bản trùng."),
    ).toBeTruthy();
    expect(screen.queryByText(/Đã nhận lớp/)).toBeNull();
    expect(screen.getByRole("button", { name: "Chấp nhận và chốt lớp" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Từ chối" })).toBeDisabled();
    await press("Thử lại");

    const posts = api.requests.filter((r) => r.method === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[1].headers.get("Idempotency-Key")).toBe(posts[0].headers.get("Idempotency-Key"));
    expect(await screen.findByText("Đã nhận lớp. Đủ 8 buổi đã được đặt vào lịch của bạn.")).toBeTruthy();
  });

  it("a tutor who lost access (403) sees the server's answer and no class", async () => {
    const pending = offer();
    api = mockApi({
      "GET /offers/{offerId}": () => withEtag(pending, 1),
      "POST /offers/{offerId}/accept": () => problem(403, "ACCESS_UNAVAILABLE", "Tài khoản không thể thực hiện thao tác này."),
    });
    await renderDetail(pending.id);
    await screen.findByText("Đang chờ bạn trả lời");
    await press("Chấp nhận và chốt lớp");
    await pressInSheet("Chấp nhận đề nghị");
    expect(await screen.findByText("Tài khoản không thể thực hiện thao tác này.")).toBeTruthy();
    expect(screen.queryByText(/Đã nhận lớp/)).toBeNull();
  });

  it.each([
    [{ state: "EXPIRED", reasonCode: "OFFER_EXPIRED" }, "Đề nghị đã hết hạn lúc 18:00 20/11/2026. Không thể chấp nhận nữa.", "Đã hết hạn"],
    [{ state: "CANCELLED", reasonCode: "PARENT_CANCELLED" }, "Phụ huynh đã hủy đề nghị này.", "Phụ huynh đã hủy"],
    [{ state: "CANCELLED", reasonCode: "NEED_CLOSED" }, "Đã kết thúc vì phụ huynh đã chốt lớp với gia sư khác.", "Đã kết thúc"],
  ] as const)("an ended offer (%o) says why and cannot be answered", async (extra, notice, label) => {
    const ended = offer({ ...extra, revision: 2 });
    api = mockApi({ "GET /offers/{offerId}": () => withEtag(ended, 2) });
    await renderDetail(ended.id);
    expect(await screen.findByText(notice)).toBeTruthy();
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Chấp nhận và chốt lớp" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Từ chối" })).toBeNull();
    expect(screen.getByRole("button", { name: "Về danh sách đề nghị" })).toBeTruthy();
  });

  it("an accepted offer leads to its class", async () => {
    const accepted = offer({ state: "ACCEPTED", classId: CLASS_ID, revision: 2 });
    api = mockApi({ "GET /offers/{offerId}": () => withEtag(accepted, 2) });
    const { onOpenClass } = await renderDetail(accepted.id);
    expect(await screen.findByText("Đã chốt lớp")).toBeTruthy();
    expect(screen.getByText("Chấm đặc: buổi đã chốt.")).toBeTruthy();
    await press("Xem lớp");
    expect(onOpenClass).toHaveBeenCalledWith(CLASS_ID);
  });

  it("an offer the tutor cannot read (404) shows the common not-found state", async () => {
    api = mockApi({ "GET /offers/{offerId}": () => problem(404, "OFFER_NOT_FOUND", "Không tìm thấy đề nghị.") });
    await renderDetail(offer().id);
    expect(await screen.findByText("Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.")).toBeTruthy();
  });
});
