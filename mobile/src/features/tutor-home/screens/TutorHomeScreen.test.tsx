import { Text, View } from "react-native";
import { useAllClasses } from "@/features/classes/api";
import { AssignedClasses } from "../components/AssignedClasses";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import { TutorHomeScreen } from "./TutorHomeScreen";

// U2c removes this block from GS01; keep its navigation and access regression cases.
function AssignedFixture({ onOpenClass }: { onOpenClass: (id: string) => void }) {
  const query = useAllClasses(null);
  return <View><Text accessibilityRole="header">Lớp của gia sư</Text><AssignedClasses query={query} onOpenClass={onOpenClass} /></View>;
}
async function renderAssigned() {
  const onOpenClass = jest.fn();
  const result = await renderScreen(<AssignedFixture onOpenClass={onOpenClass} />, { session: fakeSession("TUTOR") });
  return { ...result, onOpenClass };
}

// Fake data only (AGENTS.md).
const NOW = new Date("2026-11-22T03:00:00Z");
const PROFILE = {
  id: "4d2a9c1e-7b3f-4e8a-9c21-5f6e7d8c9b10",
  version: 1,
  revision: 1,
  status: "PENDING",
  description: "Dạy Toán 8 theo từng bước.",
  experienceMonths: 24,
  rateVnd60: 250000,
};
const verification = (state: string, over: Record<string, unknown> = {}) => ({
  id: "5e3b0d2f-8c4a-4f9b-8d32-6a7f8e9d0c21",
  profileVersionId: "6f4c1e3a-9d5b-4a0c-9e43-7b8a9f0e1d32",
  profileVersion: 1,
  state,
  scope: "Toán 8, đại số",
  reason: state === "NEEDS_INFO" || state === "REJECTED" ? "Ảnh bằng tốt nghiệp bị mờ, chưa đọc được tên trường." : null,
  decidedAt: state === "WAITING" ? null : "2026-11-21T08:00:00Z",
  approvedVersion: state === "VERIFIED" ? 1 : null,
  ...over,
});
const CALENDAR = {
  id: "7a5d2f4b-0e6c-4b1d-8f54-8c9b0a1f2e43",
  version: 1,
  timezone: "Asia/Ho_Chi_Minh",
  windows: [{ start: "2026-11-24T11:00:00Z", end: "2026-11-24T13:00:00Z", kind: "AVAILABLE" }],
};
const none = () => problem(404, "NOT_FOUND", "Không tìm thấy");

function serve({
  profile,
  verification: record,
  calendar,
  classes = () => json(200, { items: [], nextCursor: null }),
  offers = () => json(200, { items: [], nextCursor: null }),
  notifications = () => json(200, { items: [], nextCursor: null }),
}: {
  profile?: unknown;
  verification?: unknown;
  calendar?: unknown;
  /** listClasses for "Buổi sắp tới" (#14); by default the tutor has no class. */
  classes?: () => Response;
  /** listOffers and listOwnNotifications (#14 Q2); by default none. */
  offers?: () => Response;
  notifications?: () => Response;
}) {
  return mockApi({
    "GET /me/tutor-profile": () => (profile ? json(200, profile) : none()),
    "GET /me/tutor-profile/verification": () => (record ? json(200, record) : none()),
    "GET /me/tutor-calendar": () => (calendar ? json(200, calendar) : none()),
    "GET /me/classes": classes,
    "GET /me/offers": offers,
    "GET /me/notifications": notifications,
  });
}

async function renderHomeWithClient() {
  const handlers = { onOpen: jest.fn(), onSecurity: jest.fn(), onNotifications: jest.fn(), onOffers: jest.fn(), onClassSessions: jest.fn(), onOpenClass: jest.fn(), onOpenOffer: jest.fn() };
  const { queryClient } = await renderScreen(<TutorHomeScreen {...handlers} now={() => NOW} />, { session: fakeSession("TUTOR") });
  return { ...handlers, queryClient };
}

async function renderHome() {
  const handlers = { onOpen: jest.fn(), onNotifications: jest.fn(), onClassSessions: jest.fn(), onOpenClass: jest.fn(), onOpenOffer: jest.fn() };
  await renderScreen(<TutorHomeScreen {...handlers} now={() => NOW} />, { session: fakeSession("TUTOR") });
  return handlers;
}

const press = (name: string) => act(async () => fireEvent.press(screen.getByRole("button", { name })));

describe("GS01 Trang chủ gia sư", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("frame Mới đăng ký: three steps, each opening its screen, and why parents cannot find the tutor", async () => {
    server = serve({});
    const { onOpen } = await renderHome();

    expect(await screen.findByRole("header", { name: "Tổng quan giảng dạy" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Hồ sơ khi phụ huynh tìm" })).toBeOnTheScreen();
    expect(screen.getByText("Hồ sơ của bạn chưa xuất hiện khi phụ huynh tìm gia sư: chưa gửi xác minh và chưa có lịch rảnh.")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Việc cần làm" })).toBeOnTheScreen();
    for (const text of [
      "Bước 1",
      "Hoàn thiện hồ sơ chuyên môn và học phí",
      "Mô tả cách dạy, kinh nghiệm, học phí cho 60 phút.",
      "Bước 2",
      "Tải minh chứng và gửi xác minh",
      "PDF, JPEG hoặc PNG, tối đa 10 tệp.",
      "Bước 3",
      "Xác nhận lịch rảnh",
      "Phụ huynh chỉ thấy bạn khi có khung giờ rảnh đã xác nhận đủ cho chu kỳ 28 ngày.",
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }

    await press("Mở hồ sơ");
    await press("Tải minh chứng");
    await press("Nhập lịch rảnh");
    expect(onOpen.mock.calls).toEqual([["profile"], ["evidence"], ["calendar"]]);
  });

  it("INV-02 asks only for the session's own data and nothing for the hidden blocks (Đính, #14 câu 1)", async () => {
    server = serve({});
    await renderHome();
    await screen.findByText("Bước 1");

    const urls = server.requests.map((request) => new URL(request.url));
    expect(urls.map((url) => url.pathname).sort()).toEqual([
      "/api/v1/me/classes",
      "/api/v1/me/notifications",
      "/api/v1/me/offers",
      "/api/v1/me/tutor-calendar",
      "/api/v1/me/tutor-profile",
      "/api/v1/me/tutor-profile/verification",
    ]);
    // Nothing names the tutor: the lists take them from the session and get only the page size.
    const lists = ["/me/classes", "/me/offers", "/me/notifications"];
    expect(urls.filter((url) => !lists.some((list) => url.pathname.endsWith(list))).every((url) => url.search === "")).toBe(true);
    expect(urls.filter((url) => lists.some((list) => url.pathname.endsWith(list))).map((url) => url.search)).toEqual([
      "?limit=50",
      "?limit=50",
      "?limit=50",
    ]);
    expect(server.unexpected).toEqual([]);
    // "Buổi sắp tới" is on since #14 (Đính, 01/12/2026), with the frame "Chưa có lớp" words.
    expect(await screen.findByText("Chưa có buổi học nào. Buổi sẽ hiện ở đây sau khi bạn chấp nhận đề nghị.")).toBeOnTheScreen();
    // No offer waits and nothing is unread: no offer card and no "Thông báo mới".
    expect(screen.queryByText("Đề nghị nhận lớp mới, Toán 8 đại số")).toBeNull();
    expect(screen.queryByText("Thông báo mới")).toBeNull();
  });

  it("#14 Buổi sắp tới: one line per class in the frame's words, 'Xem lịch dạy' opens CL02 of the nearest", async () => {
    const klass = (n: number) => ({
      id: `3e0f7c61-5d84-4dba-8d76-90${String(n).padStart(10, "0")}`,
      studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
      studentDisplayName: "Minh An",
      tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
      revision: 1,
      state: "ACTIVE",
      priceVndSession: 375000,
      durationMinutes: n === 1 ? 120 : 90,
      effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
      goal: "Củng cố hằng đẳng thức.",
    });
    const at = (n: number, date: string) => ({
      class: klass(n),
      nextSession: {
        id: `00000000-0000-4000-8000-00000000000${n}`,
        classId: klass(n).id,
        ordinal: 1,
        revision: 1,
        state: "SCHEDULED",
        resultState: "UPCOMING",
        makeupForId: null,
        during: { start: `${date}T11:00:00Z`, end: `${date}T12:30:00Z` },
      },
    });
    server = serve({ classes: () => json(200, { items: [at(1, "2026-12-02"), at(2, "2026-11-25")], nextCursor: null }) });
    const { onClassSessions } = await renderHome();

    expect(await screen.findByRole("header", { name: "Buổi dạy sắp tới" })).toBeOnTheScreen();
    const cards = screen.getAllByRole("button", { name: /Đã chốt$/ });
    expect(cards.map((card) => card.props.accessibilityLabel)).toEqual([
      "T4 25 Th11, 18:00–19:30. 90 phút, lớp Toán 8 đại số. Đã chốt",
      "T4 2 Th12, 18:00–19:30. 120 phút, lớp Toán 8 đại số. Đã chốt",
    ]);
    // OP-25: the tutor's rows do not name the parent's tutor read; no getTutorPublic.
    expect(server.requests.some((r) => r.url.includes("public-profile"))).toBe(false);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem lịch dạy" })));
    expect(onClassSessions).toHaveBeenCalledWith(klass(2).id);
  });


  // Offers and notifications of "Việc đang chờ" and "Thông báo mới" (#14 Q2). Fake data only.
  const OFFER_SCHEDULE = ["2026-11-18", "2026-11-23"].map((day) => ({
    start: new Date(`${day}T18:00:00+07:00`).toISOString(),
    end: new Date(`${day}T19:30:00+07:00`).toISOString(),
  }));
  let offerSeq = 0;
  function anOffer(needId: string, tutorId: string, extra: Record<string, unknown> = {}) {
    offerSeq += 1;
    return {
      id: `1d2e3f4a-5b6c-4d7e-8f9a-0b1c2d3e4f${String(offerSeq).padStart(2, "0")}`,
      needId,
      needVersionId: "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43",
      revision: 1,
      state: "PENDING",
      tutorId,
      goalSnapshot: "Ôn tập phân thức đại số lớp 8.",
      durationMinutes: 90,
      frequencyPer7Days: 2,
      cycleStartDate: "2026-11-18",
      rateVnd60: 250000,
      priceVndSession: 375000,
      schedule: OFFER_SCHEDULE,
      sentAt: "2026-11-17T11:00:00Z",
      expiresAt: "2026-11-20T11:00:00Z",
      reasonCode: null,
      classId: null,
      ...extra,
    };
  }
  const note = (n: number, eventType: string, createdAt: string, read = false) => ({
    id: `2d9e6b50-4c73-4caf-9c65-8f3b2e4d10${String(n).padStart(2, "0")}`,
    eventType,
    targetType: eventType === "CLASS_CREATED" ? "CLASS" : "OFFER",
    targetId: "9f0e8d7c-6b5a-4c3d-8e2f-1a0b9c8d7e6f",
    targetVersion: "1",
    createdAt,
    read,
  });

  it("#14 a waiting offer comes first in 'Việc cần làm', in the frame's words, and opens GS05", async () => {
    const waiting = anOffer("5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b", "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032", { expiresAt: "2026-11-24T11:00:00Z" });
    server = serve({
      offers: () =>
        json(200, { items: [anOffer("5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b", "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032", { state: "ACCEPTED" }), waiting], nextCursor: null }),
    });
    const { onOpenOffer } = await renderHome();

    expect(await screen.findByText("Đề nghị nhận lớp mới, Toán 8 đại số")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Đề nghị chờ trả lời" })).toBeOnTheScreen();
    // NOW is 22/11/2026 10:00 Vietnam time.
    expect(screen.getByText("2 buổi, 90 phút, 375.000 ₫ / buổi. Hết hạn lúc 18:00 24/11/2026 (còn 56 giờ).")).toBeOnTheScreen();
    expect(screen.getByText("56h")).toBeOnTheScreen();
    expect(screen.getAllByText("Đề nghị nhận lớp mới, Toán 8 đại số")).toHaveLength(1);
    // Before the steps, as the frame "Dữ liệu xấu nhất".
    const texts = screen.getAllByText(/^(Đề nghị nhận lớp mới|Bước 1)/).map((node) => node.props.children);
    expect(texts[0]).toBe("Đề nghị nhận lớp mới, Toán 8 đại số");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem & Trả lời đề nghị ›" })));
    expect(onOpenOffer).toHaveBeenCalledWith(waiting.id);
  });

  it("INV-06 a refresh answering 403 drops the offer card loaded before (Codex, #297)", async () => {
    let reads = 0;
    const waiting = anOffer("5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b", "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032", { expiresAt: "2026-11-24T11:00:00Z" });
    server = serve({
      offers: () => {
        reads += 1;
        return reads === 1 ? json(200, { items: [waiting], nextCursor: null }) : problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền.");
      },
    });
    const { queryClient } = await renderHomeWithClient();
    expect(await screen.findByText("Đề nghị nhận lớp mới, Toán 8 đại số")).toBeOnTheScreen();

    await act(async () => queryClient.invalidateQueries({ queryKey: ["offers"] }));

    await waitFor(() => expect(screen.queryByText("Đề nghị nhận lớp mới, Toán 8 đại số")).toBeNull());
    expect(screen.queryByRole("button", { name: "Xem & Trả lời đề nghị ›" })).toBeNull();
  });

  it("#14 the tutor's unread notifications, and 'Xem tất cả thông báo' to COM01", async () => {
    server = serve({
      notifications: () =>
        json(200, { items: [note(1, "OFFER_SENT", "2026-11-18T02:15:00Z"), note(2, "CLASS_CREATED", "2026-11-17T14:02:00Z", true)], nextCursor: null }),
    });
    const { onNotifications } = await renderHome();

    expect(await screen.findByRole("header", { name: "Thông báo mới" })).toBeOnTheScreen();
    expect(screen.getByText("Bạn có đề nghị nhận lớp mới")).toBeOnTheScreen();
    expect(screen.getAllByText(/^Chưa đọc, /)).toHaveLength(1);
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem tất cả thông báo" })));
    expect(onNotifications).toHaveBeenCalledTimes(1);
  });

  it("#14 a failed class read stays in 'Buổi sắp tới'; the rest of GS01 shows", async () => {
    server = serve({ classes: () => problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền.") });
    await renderHome();

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
    expect(screen.getByText("Bước 1")).toBeOnTheScreen();
  });

  it("frame Đang chờ xác minh", async () => {
    server = serve({ profile: PROFILE, verification: verification("WAITING") });
    await renderHome();

    expect(await screen.findByText("Hồ sơ chưa xuất hiện khi phụ huynh tìm: đang chờ xác minh.")).toBeOnTheScreen();
    expect(screen.getByText("Đang chờ xác minh")).toBeOnTheScreen();
    expect(screen.getByText("Hồ sơ đang được xác minh")).toBeOnTheScreen();
    expect(screen.getByText("Bạn sẽ nhận thông báo khi có kết quả.")).toBeOnTheScreen();
    expect(screen.getByText("Bước 3")).toBeOnTheScreen();
    expect(screen.getByText("Xong")).toBeOnTheScreen();
    expect(screen.queryByText("Bước 1")).toBeNull();
    // OP-23: the verifier is never shown.
    expect(screen.queryByText(/người xác minh/i)).toBeNull();
  });

  it("frame Cần bổ sung: the reason verbatim and a way to GS03", async () => {
    server = serve({ profile: PROFILE, verification: verification("NEEDS_INFO"), calendar: CALENDAR });
    const { onOpen } = await renderHome();

    expect(await screen.findByText("Cần bổ sung")).toBeOnTheScreen();
    expect(screen.getByText("Người xác minh cần thêm thông tin")).toBeOnTheScreen();
    expect(screen.getByText("Lý do: Ảnh bằng tốt nghiệp bị mờ, chưa đọc được tên trường.")).toBeOnTheScreen();
    expect(screen.getByText("Hồ sơ chưa xuất hiện khi phụ huynh tìm: cần bổ sung hồ sơ.")).toBeOnTheScreen();
    // The label is a word beside its icon, not color alone; the icon itself is hidden from screen readers.
    expect(screen.getByTestId("icon-warning", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByTestId("icon-warning")).toBeNull();
    await press("Xem và gửi lại");
    expect(onOpen).toHaveBeenCalledWith("evidence");
  });

  it("frame Chưa được duyệt: the reason verbatim and a way to GS03", async () => {
    server = serve({ profile: PROFILE, verification: verification("REJECTED"), calendar: CALENDAR });
    const { onOpen } = await renderHome();

    expect(await screen.findByText("Chưa được duyệt")).toBeOnTheScreen();
    expect(screen.getByText("Hồ sơ chưa được duyệt")).toBeOnTheScreen();
    expect(screen.getByText("Lý do: Ảnh bằng tốt nghiệp bị mờ, chưa đọc được tên trường.")).toBeOnTheScreen();
    expect(screen.getByText("Hồ sơ chưa xuất hiện khi phụ huynh tìm: hồ sơ chưa được duyệt.")).toBeOnTheScreen();
    await press("Sửa hồ sơ và gửi lại");
    expect(onOpen).toHaveBeenCalledWith("evidence");
  });

  it.each([
    ["WAITING", "Hồ sơ đang được xác minh", "Phụ huynh vẫn thấy bản hồ sơ đã duyệt trước của bạn. Bản sửa: đang chờ xác minh."],
    ["NEEDS_INFO", "Người xác minh cần thêm thông tin", "Phụ huynh vẫn thấy bản hồ sơ đã duyệt trước của bạn. Bản sửa: cần bổ sung."],
    ["REJECTED", "Hồ sơ chưa được duyệt", "Phụ huynh vẫn thấy bản hồ sơ đã duyệt trước của bạn. Bản sửa: chưa được duyệt."],
  ])("OP-24 %s of an edit: parents still see the approved version, never \"chưa xuất hiện\" (Đính, #14 Q1)", async (state, card, message) => {
    server = serve({
      profile: { ...PROFILE, version: 2 },
      verification: verification(state, { profileVersion: 2, approvedVersion: 1 }),
      calendar: CALENDAR,
    });
    await renderHome();

    expect(await screen.findByText(card)).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Hồ sơ khi phụ huynh tìm" })).toBeOnTheScreen();
    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(screen.queryByText(/chưa xuất hiện/)).toBeNull();
  });

  it("OP-24 an edit while the approved version is public but no calendar: not listed, the card keeps the edit's state (Đính, #206)", async () => {
    server = serve({
      profile: { ...PROFILE, version: 2 },
      verification: verification("NEEDS_INFO", { profileVersion: 2, approvedVersion: 1 }),
      calendar: null,
    });
    await renderHome();

    expect(await screen.findByText("Người xác minh cần thêm thông tin")).toBeOnTheScreen();
    expect(screen.getByText("Hồ sơ của bạn chưa xuất hiện khi phụ huynh tìm gia sư: chưa có lịch rảnh.")).toBeOnTheScreen();
    expect(screen.queryByText(/vẫn thấy/)).toBeNull();
    expect(screen.getByText("Xác nhận lịch rảnh")).toBeOnTheScreen();
  });

  it("frame Đang nhận lớp: verified, listed, with the approved rate and self-declared experience", async () => {
    server = serve({ profile: PROFILE, verification: verification("VERIFIED"), calendar: CALENDAR });
    await renderHome();

    expect(await screen.findByText("Đã xác minh: Toán 8, đại số")).toBeOnTheScreen();
    expect(screen.getByText("Phụ huynh có thể thấy và gửi đề nghị cho bạn. Học phí 250.000 ₫ / 60 phút; kinh nghiệm là tự khai.")).toBeOnTheScreen();
    // No step left and no offer waiting: frame "Chưa có lớp" (23:690) under "Việc cần làm" (#14 Q2).
    expect(await screen.findByText("Không có việc chờ")).toBeOnTheScreen();
    expect(screen.queryByRole("header", { name: "Việc cần làm" })).toBeNull();
    expect(screen.getByText("Chưa có đề nghị mới")).toBeOnTheScreen();
    expect(screen.getByText("Đề nghị từ phụ huynh sẽ hiện ở đây và trong Thông báo.")).toBeOnTheScreen();
    assertMobileA11y();
  });

  it("frame Lỗi tải: the shared error with a retry", async () => {
    // Reads retry twice on 5xx with the default backoff before the error shows (as PH01's test).
    let attempts = 0;
    server = mockApi({
      "GET /me/tutor-profile": () => {
        attempts += 1;
        return attempts <= 3 ? problem(503, "UNAVAILABLE", "Dịch vụ tạm thời không sẵn sàng.") : json(200, PROFILE);
      },
      "GET /me/tutor-profile/verification": none,
      "GET /me/tutor-calendar": none,
    });
    await renderHome();

    // GS05, COM01 and AUTH06 stay reachable from the tab bar of the layout (#205, features/navigation).
    expect(await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.", {}, { timeout: 10_000 })).toBeOnTheScreen();
    await press("Thử lại");

    expect(await screen.findByText("Bước 2")).toBeOnTheScreen();
  }, 15_000);

  it("shows lost access when the server refuses the tutor area", async () => {
    server = mockApi({
      "GET /me/tutor-profile": () => problem(403, "ACCESS_UNAVAILABLE", "Không có quyền"),
      "GET /me/tutor-profile/verification": none,
      "GET /me/tutor-calendar": none,
    });
    await renderHome();

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
    expect(screen.queryByText("Bước 1")).toBeNull();
  });

  it("lets the longest reason wrap instead of cutting it (worst data, 200% text)", async () => {
    const reason = "Minh chứng không khớp môn và cấp học đã đăng ký. ".repeat(30).trim().slice(0, 2000);
    server = serve({ profile: PROFILE, verification: verification("NEEDS_INFO", { reason }) });
    await renderHome();

    const text = await screen.findByText(`Lý do: ${reason}`);
    expect(text).not.toHaveProp("numberOfLines");
    expect(text).not.toHaveProp("maxFontSizeMultiplier");
    expect(screen.getByText("Hồ sơ chưa xuất hiện khi phụ huynh tìm: cần bổ sung hồ sơ.")).not.toHaveProp("numberOfLines");
  });

  it("exposes CL01 in 'Lớp đang phụ trách' for classes without upcoming sessions or ENDED (#205)", async () => {
    const class1Id = "3e0f7c61-5d84-4dba-8d76-900000000001";
    const class2Id = "3e0f7c61-5d84-4dba-8d76-900000000002";
    const class3Id = "3e0f7c61-5d84-4dba-8d76-900000000003";
    const makeClass = (id: string, studentDisplayName: string, state: "ACTIVE" | "ENDED") => ({
      id,
      studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
      studentDisplayName,
      tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
      revision: 1,
      state,
      priceVndSession: 375000,
      durationMinutes: 90,
      effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
      goal: "Củng cố hằng đẳng thức.",
    });
    const session = (classId: string) => ({
      id: "00000000-0000-4000-8000-000000000010",
      classId,
      ordinal: 1,
      revision: 1,
      state: "SCHEDULED",
      resultState: "UPCOMING",
      makeupForId: null,
      during: { start: "2026-11-25T11:00:00Z", end: "2026-11-25T12:30:00Z" },
    });
    server = serve({
      classes: () =>
        json(200, {
          items: [
            { class: makeClass(class1Id, "Minh An", "ACTIVE"), nextSession: null },
            { class: makeClass(class2Id, "Bảo Ngọc", "ENDED"), nextSession: session(class2Id) },
            { class: makeClass(class3Id, "Gia Huy", "ACTIVE"), nextSession: session(class3Id) },
          ],
          nextCursor: null,
        }),
    });
    const { onOpenClass } = await renderAssigned();

    expect(await screen.findByRole("header", { name: "Lớp đang phụ trách" })).toBeOnTheScreen();
    expect(screen.getByText("Toán 8 · Minh An")).toBeOnTheScreen();
    expect(screen.getByText("Toán 8 · Bảo Ngọc")).toBeOnTheScreen();
    expect(screen.getByText("Toán 8 · Gia Huy")).toBeOnTheScreen();
    expect(screen.getAllByText("Đang học")).toHaveLength(2);
    expect(screen.getByText("Đã kết thúc")).toBeOnTheScreen();
    expect(screen.getAllByText(/^Buổi tới: /).map((node) => node.props.children)).toEqual([
      "Buổi tới: Thứ 4, 25/11/2026, 18:00–19:30",
    ]);

    const openButtons = screen.getAllByRole("button", { name: "Xem lớp" });
    expect(openButtons).toHaveLength(3);
    await act(async () => fireEvent.press(openButtons[0]));
    await act(async () => fireEvent.press(openButtons[1]));
    expect(onOpenClass.mock.calls).toEqual([[class1Id], [class3Id]]);
  });

  it("INV-06 drops 'Lớp đang phụ trách' on refresh 403", async () => {
    let reads = 0;
    server = serve({
      classes: () => {
        reads += 1;
        return reads === 1
          ? json(200, {
              items: [
                {
                  class: {
                    id: "3e0f7c61-5d84-4dba-8d76-900000000001",
                    studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
                    studentDisplayName: "Minh An",
                    tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
                    revision: 1,
                    state: "ACTIVE",
                    priceVndSession: 375000,
                    durationMinutes: 90,
                    effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
                    goal: "Củng cố hằng đẳng thức.",
                  },
                  nextSession: null,
                },
              ],
              nextCursor: null,
            })
          : problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền.");
      },
    });
    const { queryClient } = await renderAssigned();
    expect(await screen.findByText("Toán 8 · Minh An")).toBeOnTheScreen();

    await act(async () => queryClient.invalidateQueries({ queryKey: ["classes", "list"] }));

    await waitFor(() => expect(screen.queryByRole("header", { name: "Lớp đang phụ trách" })).toBeNull());
    expect(screen.queryByText("Toán 8 · Minh An")).toBeNull();
  });

  it("exposes GS04 from 'Hồ sơ khi phụ huynh tìm' once open availability already exists (#205)", async () => {
    server = serve({ profile: PROFILE, verification: verification("VERIFIED"), calendar: CALENDAR });
    const { onOpen } = await renderHome();

    expect(await screen.findByRole("button", { name: "Cập nhật lịch rảnh" })).toBeOnTheScreen();
    await press("Cập nhật lịch rảnh");
    expect(onOpen).toHaveBeenCalledWith("calendar");
  });

  it("hides 'Cập nhật lịch rảnh' in 'Hồ sơ khi phụ huynh tìm' while Step 3 is in 'Việc cần làm'", async () => {
    server = serve({ profile: PROFILE, verification: verification("VERIFIED"), calendar: null });
    await renderHome();

    expect(await screen.findByRole("button", { name: "Nhập lịch rảnh" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Cập nhật lịch rảnh" })).toBeNull();
  });

  it("shows Lát 2 unread notification titles in 'Thông báo mới' on GS01", async () => {
    server = serve({
      notifications: () =>
        json(200, {
          items: [
            note(1, "SCHEDULE_CHANGE_PENDING", "2026-11-18T02:15:00Z"),
            note(2, "CLASS_GOAL_PROPOSED", "2026-11-17T14:02:00Z"),
            note(3, "CLASS_ENDED", "2026-11-16T11:00:00Z"),
          ],
          nextCursor: null,
        }),
    });
    await renderHome();

    expect(await screen.findByText("Có đề xuất đổi lịch, cần bạn trả lời")).toBeOnTheScreen();
    expect(screen.getByText("Có đề xuất đổi mục tiêu lớp, cần bạn duyệt")).toBeOnTheScreen();
    expect(screen.getByText("Lớp học đã kết thúc")).toBeOnTheScreen();
  });
});
