import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Notification } from "../api";
import { NotificationsScreen } from "./NotificationsScreen";

// COM01 (UC15, FR-41). Event types are those #237 delivers.
const note = (id: string, eventType: string, createdAt: string, read = false): Notification => ({
  id,
  eventType,
  targetType: eventType === "CLASS_CREATED" ? "CLASS" : "OFFER",
  targetId: "9f0e8d7c-6b5a-4c3d-8e2f-1a0b9c8d7e6f",
  targetVersion: "1",
  createdAt,
  read,
});

const REPLIED = note("0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", "OFFER_REJECTED", "2026-11-18T02:15:00Z");
const CLASS = note("1c8d5a4f-3b62-4b9f-8b54-7e2a1d3c0f21", "CLASS_CREATED", "2026-11-17T14:02:00Z");
const EXPIRED = note("2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032", "OFFER_EXPIRED", "2026-11-15T11:00:00Z", true);

const page = (items: Notification[], nextCursor: string | null = null) => json(200, { items, nextCursor });
const markedRead = (item: Notification) => json(200, { ...item, read: true });

const press = (name: string) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const posts = (server: ReturnType<typeof mockApi>) => server.requests.filter((r) => r.method === "POST");

describe("COM01 Hộp thông báo", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  const renderInbox = (
    role: "PARENT" | "TUTOR" = "PARENT",
    onOpenClass?: (classId: string) => void,
    onOpenOffer?: (offerId: string) => void,
    extra: Partial<Parameters<typeof NotificationsScreen>[0]> = {},
  ) =>
    renderScreen(
      <NotificationsScreen
        role={role}
        onOpenClass={onOpenClass}
        onOpenOffer={onOpenOffer}
        {...extra}
      />,
      { session: fakeSession(role) },
    );

  it("shows the parent's notifications newest first, with words for unread, not colour alone", async () => {
    server = mockApi({ "GET /me/notifications": () => page([REPLIED, CLASS, EXPIRED]) });
    await renderInbox("PARENT");

    expect(await screen.findByText("Gia sư đã trả lời đề nghị của bạn")).toBeOnTheScreen();
    // 24-hour Vietnam time, as in Figma "Chưa đọc, 09:15 18/11/2026".
    expect(screen.getByLabelText(new RegExp("Chưa đọc, 09:15 18/11/2026$"))).toBeOnTheScreen();
    expect(screen.getByLabelText(new RegExp("Chưa đọc, 21:02 17/11/2026$"))).toBeOnTheScreen();
    expect(screen.getByLabelText(new RegExp("Đã đọc, 18:00 15/11/2026$"))).toBeOnTheScreen();
    expect(screen.getByText("Một đề nghị của bạn đã hết hạn")).toBeOnTheScreen();
    // The server's order is kept.
    expect(screen.getAllByLabelText(/, (Chưa đọc|Đã đọc), /).map((node) => node.props.accessibilityLabel.match(/(?:Chưa đọc|Đã đọc), .+$/)[0])).toEqual([
      "Chưa đọc, 09:15 18/11/2026",
      "Chưa đọc, 21:02 17/11/2026",
      "Đã đọc, 18:00 15/11/2026",
    ]);
    const url = new URL(server.requests[0].url);
    expect(url.searchParams.get("limit")).toBe("50");
    expect(url.searchParams.has("cursor")).toBe(false);
    expect(server.unexpected).toEqual([]);
  });

  it("uses the tutor's wording, with Đính's words where Figma has none (#74, 28/11/2026)", async () => {
    server = mockApi({
      "GET /me/notifications": () =>
        page([
          note("3e0f7c61-5d84-4dba-8d76-903c3f5e2143", "OFFER_SENT", "2026-11-18T11:00:00Z"),
          note("4f108d72-6e95-4ecb-9e87-a14d406f3254", "OFFER_CANCELLED", "2026-11-16T13:15:00Z", true),
          note("50219e83-7fa6-4fdc-8f98-b25e5170436a", "CLASS_CREATED", "2026-11-12T14:02:00Z", true),
          note("61320f94-80b7-4aed-90a9-c36f6281547b", "OFFER_EXPIRED", "2026-11-11T01:00:00Z", true),
          note("72431fa5-91c8-4bfe-a1ba-d47073925680", "SOMETHING_NEW", "2026-11-10T01:30:00Z", true),
        ]),
    });
    await renderInbox("TUTOR");

    expect(await screen.findByText("Bạn có đề nghị nhận lớp mới")).toBeOnTheScreen();
    expect(screen.getByText("Phụ huynh đã hủy một đề nghị")).toBeOnTheScreen();
    expect(screen.getByText("Lớp học đã được chốt")).toBeOnTheScreen();
    expect(screen.getByText("Một đề nghị nhận lớp đã hết hạn")).toBeOnTheScreen();
    // An event type the app does not know still shows, and can still be marked read.
    expect(screen.getByText("Bạn có thông báo mới")).toBeOnTheScreen();
  });

  it("shows the empty state", async () => {
    server = mockApi({ "GET /me/notifications": () => page([]) });
    await renderInbox();

    expect(await screen.findByText("Chưa có thông báo. Phản hồi đề nghị và lớp đã chốt sẽ hiện ở đây.")).toBeOnTheScreen();
  });

  it("shows lost access when the inbox cannot be read", async () => {
    server = mockApi({ "GET /me/notifications": () => problem(403, "ACCESS_UNAVAILABLE", "Không có quyền") });
    await renderInbox();

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });

  it("shows the load error with a retry that reads the inbox again", async () => {
    // Reads retry twice on 5xx with the default backoff before the error shows.
    let attempts = 0;
    server = mockApi({
      "GET /me/notifications": () => {
        attempts += 1;
        return attempts <= 3 ? problem(503, "UNAVAILABLE", "Dịch vụ tạm thời không sẵn sàng.") : page([REPLIED]);
      },
    });
    await renderInbox();

    expect(await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.", {}, { timeout: 10_000 })).toBeOnTheScreen();
    await press("Thử lại");

    expect(await screen.findByText("Gia sư đã trả lời đề nghị của bạn")).toBeOnTheScreen();
  }, 15_000);

  it("loads the next page with the cursor and appends it", async () => {
    server = mockApi({
      "GET /me/notifications": (request) =>
        new URL(request.url).searchParams.get("cursor") === "page-2" ? page([EXPIRED]) : page([REPLIED, CLASS], "page-2"),
    });
    await renderInbox();
    expect(await screen.findByText("Đang hiện 2 thông báo mới nhất.")).toBeOnTheScreen();

    await press("Xem thêm");

    expect(await screen.findByText("Một đề nghị của bạn đã hết hạn")).toBeOnTheScreen();
    expect(screen.getByText("Gia sư đã trả lời đề nghị của bạn")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Xem thêm" })).toBeNull();
    expect(screen.queryByText(/^Đang hiện/)).toBeNull();
    expect(new URL(server.requests[1].url).searchParams.get("cursor")).toBe("page-2");
  });

  it("marks an unread notification read only after the server confirms", async () => {
    let confirm: () => void = () => undefined;
    server = mockApi({
      "GET /me/notifications": () => page([REPLIED, CLASS]),
      "POST /notifications/{notificationId}/read": () =>
        new Promise<Response>((resolve) => (confirm = () => resolve(markedRead(REPLIED)))),
    });
    await renderInbox();
    await screen.findByText("Gia sư đã trả lời đề nghị của bạn");

    await press("Gia sư đã trả lời đề nghị của bạn, Chưa đọc, 09:15 18/11/2026");

    expect(await screen.findByText("Đang gửi…")).toBeOnTheScreen();
    expect(screen.getByLabelText(new RegExp("Chưa đọc, 09:15 18/11/2026$"))).toBeOnTheScreen();

    await act(async () => confirm());

    expect(await screen.findByLabelText(new RegExp("Đã đọc, 09:15 18/11/2026$"))).toBeOnTheScreen();
    expect(screen.queryByText("Đang gửi…")).toBeNull();
    // The other notification is untouched, and no success message is invented.
    expect(screen.getByLabelText(new RegExp("Chưa đọc, 21:02 17/11/2026$"))).toBeOnTheScreen();
    const [post] = posts(server);
    expect(new URL(post.url).pathname).toBe(`/api/v1/notifications/${REPLIED.id}/read`);
    expect(post.headers.get("Idempotency-Key")).toMatch(/^[0-9a-f]{32}$/);
    expect(server.unexpected).toEqual([]);
  });

  it("does not send anything for a notification already read", async () => {
    server = mockApi({ "GET /me/notifications": () => page([EXPIRED]) });
    await renderInbox();
    await screen.findByText("Một đề nghị của bạn đã hết hạn");

    expect(screen.queryByRole("button", { name: /Một đề nghị của bạn đã hết hạn/ })).toBeNull();
    await act(async () => fireEvent.press(screen.getByText("Một đề nghị của bạn đã hết hạn")));

    expect(posts(server)).toHaveLength(0);
  });

  it.each([
    [404, "NOTIFICATION_NOT_FOUND"],
    [403, "ACCESS_UNAVAILABLE"],
  ])("shows lost access when marking gets %i, and keeps the item unread (AC-UC15-03)", async (status, code) => {
    server = mockApi({
      "GET /me/notifications": () => page([REPLIED]),
      "POST /notifications/{notificationId}/read": () => problem(status, code, "Không tìm thấy thông báo."),
    });
    await renderInbox();
    await screen.findByText("Gia sư đã trả lời đề nghị của bạn");

    await press("Gia sư đã trả lời đề nghị của bạn, Chưa đọc, 09:15 18/11/2026");

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
    expect(screen.getByLabelText(new RegExp("Chưa đọc, 09:15 18/11/2026$"))).toBeOnTheScreen();
  });

  it.each([
    ["a lost connection", () => Promise.reject(new TypeError("Network request failed"))],
    ["a 5xx", () => problem(503, "UNAVAILABLE", "Dịch vụ tạm thời không sẵn sàng.")],
  ])("treats %s as an unknown outcome and retries with the same key", async (_name, firstAnswer) => {
    let attempts = 0;
    server = mockApi({
      "GET /me/notifications": () => page([REPLIED]),
      "POST /notifications/{notificationId}/read": () => {
        attempts += 1;
        return attempts === 1 ? firstAnswer() : markedRead(REPLIED);
      },
    });
    await renderInbox();
    await screen.findByText("Gia sư đã trả lời đề nghị của bạn");

    await press("Gia sư đã trả lời đề nghị của bạn, Chưa đọc, 09:15 18/11/2026");
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    expect(screen.getByLabelText(new RegExp("Chưa đọc, 09:15 18/11/2026$"))).toBeOnTheScreen();

    await press("Thử lại");

    expect(await screen.findByLabelText(new RegExp("Đã đọc, 09:15 18/11/2026$"))).toBeOnTheScreen();
    const keys = posts(server).map((r) => r.headers.get("Idempotency-Key"));
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it("retries with the same key when the same notification is pressed again after an unknown outcome", async () => {
    let attempts = 0;
    server = mockApi({
      "GET /me/notifications": () => page([REPLIED]),
      "POST /notifications/{notificationId}/read": () => {
        attempts += 1;
        return attempts === 1 ? Promise.reject(new TypeError("Network request failed")) : markedRead(REPLIED);
      },
    });
    await renderInbox();
    await screen.findByText("Gia sư đã trả lời đề nghị của bạn");

    await press("Gia sư đã trả lời đề nghị của bạn, Chưa đọc, 09:15 18/11/2026");
    await screen.findByText(/Chưa rõ kết quả/);
    await press("Gia sư đã trả lời đề nghị của bạn, Chưa đọc, 09:15 18/11/2026");

    expect(await screen.findByLabelText(new RegExp("Đã đọc, 09:15 18/11/2026$"))).toBeOnTheScreen();
    const keys = posts(server).map((r) => r.headers.get("Idempotency-Key"));
    expect(keys[1]).toBe(keys[0]);
  });

  it("uses a new key for another notification after an unknown outcome, so it is not rejected as reused", async () => {
    server = mockApi({
      "GET /me/notifications": () => page([REPLIED, CLASS]),
      "POST /notifications/{notificationId}/read": (request) =>
        request.url.includes(REPLIED.id) ? Promise.reject(new TypeError("Network request failed")) : markedRead(CLASS),
    });
    await renderInbox();
    await screen.findByText("Gia sư đã trả lời đề nghị của bạn");

    await press("Gia sư đã trả lời đề nghị của bạn, Chưa đọc, 09:15 18/11/2026");
    await screen.findByText(/Chưa rõ kết quả/);
    await press("Lớp học đã được chốt, Chưa đọc, 21:02 17/11/2026");

    expect(await screen.findByLabelText(new RegExp("Đã đọc, 21:02 17/11/2026$"))).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText(/Chưa rõ kết quả/)).toBeNull());
    const keys = posts(server).map((r) => r.headers.get("Idempotency-Key"));
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
  });
  describe("opening leads to the class or the offer (COM01: mark read, then CL01 or PH09)", () => {
    const CLASS_READ = { ...CLASS, read: true };

    it("marks a class notification read, then opens its class once the server confirms", async () => {
      let confirm: () => void = () => undefined;
      server = mockApi({
        "GET /me/notifications": () => page([CLASS]),
        "POST /notifications/{notificationId}/read": () =>
          new Promise<Response>((resolve) => (confirm = () => resolve(markedRead(CLASS)))),
      });
      const onOpenClass = jest.fn();
      await renderInbox("PARENT", onOpenClass);
      await screen.findByText("Lớp học đã được chốt");

      await press("Lớp học đã được chốt, Chưa đọc, 21:02 17/11/2026");
      expect(await screen.findByText("Đang gửi…")).toBeOnTheScreen();
      expect(onOpenClass).not.toHaveBeenCalled();

      await act(async () => confirm());

      await waitFor(() => expect(onOpenClass).toHaveBeenCalledWith(CLASS.targetId));
      expect(onOpenClass).toHaveBeenCalledTimes(1);
      expect(posts(server)).toHaveLength(1);
    });

    it("after an unknown outcome, opens the class once when 'Thử lại' with the same key is confirmed", async () => {
      let attempts = 0;
      server = mockApi({
        "GET /me/notifications": () => page([CLASS]),
        "POST /notifications/{notificationId}/read": () => {
          attempts += 1;
          return attempts === 1 ? Promise.reject(new TypeError("Network request failed")) : markedRead(CLASS);
        },
      });
      const onOpenClass = jest.fn();
      await renderInbox("PARENT", onOpenClass);
      await screen.findByText("Lớp học đã được chốt");

      await press("Lớp học đã được chốt, Chưa đọc, 21:02 17/11/2026");
      await screen.findByText(/Chưa rõ kết quả/);
      expect(onOpenClass).not.toHaveBeenCalled();

      await press("Thử lại");

      await waitFor(() => expect(onOpenClass).toHaveBeenCalledWith(CLASS.targetId));
      expect(onOpenClass).toHaveBeenCalledTimes(1);
      const keys = posts(server).map((r) => r.headers.get("Idempotency-Key"));
      expect(keys).toHaveLength(2);
      expect(keys[1]).toBe(keys[0]);
    });

    it("opens the class of a notification already read without sending anything", async () => {
      server = mockApi({ "GET /me/notifications": () => page([CLASS_READ, EXPIRED]) });
      const onOpenClass = jest.fn();
      await renderInbox("TUTOR", onOpenClass);
      await screen.findByText("Lớp học đã được chốt");

      await press("Lớp học đã được chốt, Đã đọc, 21:02 17/11/2026");

      expect(onOpenClass).toHaveBeenCalledWith(CLASS.targetId);
      expect(posts(server)).toHaveLength(0);
    });

    it("keeps a read offer notification as plain text when the inbox has no screen to open it on", async () => {
      server = mockApi({ "GET /me/notifications": () => page([EXPIRED]) });
      await renderInbox("TUTOR", jest.fn());
      await screen.findByText("Một đề nghị nhận lớp đã hết hạn");

      expect(screen.queryByRole("button", { name: /Một đề nghị nhận lớp đã hết hạn/ })).toBeNull();
    });

    it("marks the parent's offer notification read, then opens the offer on PH09 once the server confirms", async () => {
      server = mockApi({
        "GET /me/notifications": () => page([REPLIED]),
        "POST /notifications/{notificationId}/read": () => markedRead(REPLIED),
      });
      const onOpenClass = jest.fn();
      const onOpenOffer = jest.fn();
      await renderInbox("PARENT", onOpenClass, onOpenOffer);
      await screen.findByText("Gia sư đã trả lời đề nghị của bạn");

      await press("Gia sư đã trả lời đề nghị của bạn, Chưa đọc, 09:15 18/11/2026");

      await waitFor(() => expect(onOpenOffer).toHaveBeenCalledWith(REPLIED.targetId));
      expect(onOpenOffer).toHaveBeenCalledTimes(1);
      expect(onOpenClass).not.toHaveBeenCalled();
      expect(posts(server)).toHaveLength(1);
    });

    it("after an unknown outcome, opens the parent's offer once when 'Thử lại' with the same key is confirmed", async () => {
      let attempts = 0;
      server = mockApi({
        "GET /me/notifications": () => page([REPLIED]),
        "POST /notifications/{notificationId}/read": () => {
          attempts += 1;
          return attempts === 1 ? Promise.reject(new TypeError("Network request failed")) : markedRead(REPLIED);
        },
      });
      const onOpenOffer = jest.fn();
      await renderInbox("PARENT", jest.fn(), onOpenOffer);
      await screen.findByText("Gia sư đã trả lời đề nghị của bạn");

      await press("Gia sư đã trả lời đề nghị của bạn, Chưa đọc, 09:15 18/11/2026");
      await screen.findByText(/Chưa rõ kết quả/);
      expect(onOpenOffer).not.toHaveBeenCalled();

      await press("Thử lại");

      await waitFor(() => expect(onOpenOffer).toHaveBeenCalledWith(REPLIED.targetId));
      expect(onOpenOffer).toHaveBeenCalledTimes(1);
      const keys = posts(server).map((r) => r.headers.get("Idempotency-Key"));
      expect(keys).toHaveLength(2);
      expect(keys[1]).toBe(keys[0]);
    });

    it("opens the parent's offer of a notification already read without sending anything", async () => {
      server = mockApi({ "GET /me/notifications": () => page([EXPIRED]) });
      const onOpenOffer = jest.fn();
      await renderInbox("PARENT", jest.fn(), onOpenOffer);
      await screen.findByText("Một đề nghị của bạn đã hết hạn");

      await press("Một đề nghị của bạn đã hết hạn, Đã đọc, 18:00 15/11/2026");

      expect(onOpenOffer).toHaveBeenCalledWith(EXPIRED.targetId);
      expect(posts(server)).toHaveLength(0);
    });

    it("marks the tutor's offer notification read, then opens the offer on GS05 once the server confirms", async () => {
      const SENT = note("3e0f7c61-5d84-4dba-8d76-9a4c3f5e2b43", "OFFER_SENT", "2026-11-18T02:15:00Z");
      server = mockApi({
        "GET /me/notifications": () => page([SENT]),
        "POST /notifications/{notificationId}/read": () => markedRead(SENT),
      });
      const onOpenClass = jest.fn();
      const onOpenOffer = jest.fn();
      await renderInbox("TUTOR", onOpenClass, onOpenOffer);
      await screen.findByText("Bạn có đề nghị nhận lớp mới");

      await press("Bạn có đề nghị nhận lớp mới, Chưa đọc, 09:15 18/11/2026");

      await waitFor(() => expect(onOpenOffer).toHaveBeenCalledWith(SENT.targetId));
      expect(onOpenOffer).toHaveBeenCalledTimes(1);
      expect(onOpenClass).not.toHaveBeenCalled();
      expect(posts(server)).toHaveLength(1);
    });

    it("opens the tutor's offer of a notification already read without sending anything", async () => {
      const EXPIRED_TUTOR = note("61320f94-80b7-4aed-90a9-c36f6281547b", "OFFER_EXPIRED", "2026-11-11T01:00:00Z", true);
      server = mockApi({ "GET /me/notifications": () => page([EXPIRED_TUTOR]) });
      const onOpenOffer = jest.fn();
      await renderInbox("TUTOR", jest.fn(), onOpenOffer);
      await screen.findByText("Một đề nghị nhận lớp đã hết hạn");

      await press("Một đề nghị nhận lớp đã hết hạn, Đã đọc, 08:00 11/11/2026");

      expect(onOpenOffer).toHaveBeenCalledWith(EXPIRED_TUTOR.targetId);
      expect(posts(server)).toHaveLength(0);
    });

    it("stays on the inbox when the mark is refused or in doubt", async () => {
      server = mockApi({
        "GET /me/notifications": () => page([CLASS]),
        "POST /notifications/{notificationId}/read": () => problem(403, "ACCESS_UNAVAILABLE", "Không có quyền"),
      });
      const onOpenClass = jest.fn();
      await renderInbox("PARENT", onOpenClass);
      await screen.findByText("Lớp học đã được chốt");

      await press("Lớp học đã được chốt, Chưa đọc, 21:02 17/11/2026");

      expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
      expect(onOpenClass).not.toHaveBeenCalled();
    });

    it("resolves and opens SCHEDULE_CHANGE after marking read", async () => {
      const REQUEST_ID = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
      const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
      const ITEM: Notification = {
        id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e",
        eventType: "SCHEDULE_CHANGE_PENDING",
        targetType: "SCHEDULE_CHANGE",
        targetId: REQUEST_ID,
        targetVersion: "1",
        createdAt: "2026-11-18T02:15:00Z",
        read: false,
      };
      server = mockApi({
        "GET /me/notifications": () => page([ITEM]),
        "POST /notifications/{notificationId}/read": () => markedRead(ITEM),
        "GET /schedule-change-requests/{requestId}": () =>
          json(200, {
            id: REQUEST_ID,
            classId: CLASS_ID,
            originalSessionId: "00000000-0000-4000-8000-000000000001",
            kind: "RESCHEDULE",
            revision: 1,
            proposerId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
            proposedDuring: { start: "2026-11-25T11:00:00Z", end: "2026-11-25T12:30:00Z" },
            reason: "Đổi lịch học",
            state: "PENDING",
            expiresAt: "2026-11-20T02:15:00Z",
            resultSessionId: null,
            failureCode: null,
          }),
      });
      const onOpenScheduleChange = jest.fn();
      await renderInbox("TUTOR", undefined, undefined, { onOpenScheduleChange });
      await screen.findByText("Có đề xuất đổi lịch, cần bạn trả lời");

      await press("Có đề xuất đổi lịch, cần bạn trả lời, Chưa đọc, 09:15 18/11/2026");

      await waitFor(() =>
        expect(onOpenScheduleChange).toHaveBeenCalledWith({ classId: CLASS_ID, requestId: REQUEST_ID }),
      );
      expect(posts(server)).toHaveLength(1);
      expect(server.unexpected).toEqual([]);
    });

    it("resolves and opens LESSON_LOG_VERSION after marking read", async () => {
      const LOG_ID = "9c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f";
      const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
      const SESSION_ID = "00000000-0000-4000-8000-000000000002";
      const ITEM: Notification = {
        id: "0d1e2f3a-4b5c-4d6e-9f7a-8b9c0d1e2f3a",
        eventType: "LESSON_LOG_PUBLISHED",
        targetType: "LESSON_LOG_VERSION",
        targetId: LOG_ID,
        targetVersion: LOG_ID,
        createdAt: "2026-11-18T02:15:00Z",
        read: false,
      };
      server = mockApi({
        "GET /me/notifications": () => page([ITEM]),
        "POST /notifications/{notificationId}/read": () => markedRead(ITEM),
        "GET /lesson-log-versions/{logVersionId}": () =>
          json(200, {
            id: LOG_ID,
            classId: CLASS_ID,
            sessionId: SESSION_ID,
            version: 1,
            headRevision: 2,
            status: "PUBLISHED",
            reportedAttendance: "PRESENT",
            actualDuring: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
            taughtContent: "Ôn tập hằng đẳng thức.",
            professionalFeedback: "",
            nextPlan: "",
            publishedAt: "2026-11-18T13:00:00Z",
            attendanceState: "PENDING",
            eligibleForNewAiContext: false,
          }),
      });
      const onOpenLessonLog = jest.fn();
      await renderInbox("PARENT", undefined, undefined, { onOpenLessonLog });
      await screen.findByText("Gia sư đã gửi nhật ký buổi học, cần bạn xác nhận");

      await press("Gia sư đã gửi nhật ký buổi học, cần bạn xác nhận, Chưa đọc, 09:15 18/11/2026");

      await waitFor(() =>
        expect(onOpenLessonLog).toHaveBeenCalledWith({ classId: CLASS_ID, sessionId: SESSION_ID }),
      );
      expect(server.unexpected).toEqual([]);
    });

    it("resolves an already-read MATERIAL_VERSION without marking read again", async () => {
      const MATERIAL_ID = "1e2f3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b";
      const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
      const ITEM: Notification = {
        id: "2f3a4b5c-6d7e-4f8a-9b0c-1d2e3f4a5b6c",
        eventType: "MATERIAL_EXTRACTION_REVIEW",
        targetType: "MATERIAL_VERSION",
        targetId: MATERIAL_ID,
        targetVersion: MATERIAL_ID,
        createdAt: "2026-11-18T02:15:00Z",
        read: true,
      };
      server = mockApi({
        "GET /me/notifications": () => page([ITEM]),
        "GET /material-versions/{materialVersionId}": () =>
          json(200, {
            id: MATERIAL_ID,
            classId: CLASS_ID,
            materialId: "3a4b5c6d-7e8f-4a9b-8c0d-1e2f3a4b5c6d",
            version: 1,
            revision: 1,
            accessEpoch: 1,
            title: "Đề cương Toán 8",
            state: "REVIEW",
            capabilities: { viewOriginal: true, downloadOriginal: true, useAi: false, readDerivative: false },
            failureCode: null,
            mediaType: "application/pdf",
            pageCount: 2,
            segmentCount: 1,
            lowTextPages: [],
          }),
      });
      const onOpenMaterial = jest.fn();
      await renderInbox("TUTOR", undefined, undefined, { onOpenMaterial });
      await screen.findByText("Học liệu đã trích xuất, cần kiểm tra đoạn nguồn");

      await press("Học liệu đã trích xuất, cần kiểm tra đoạn nguồn, Đã đọc, 09:15 18/11/2026");

      await waitFor(() =>
        expect(onOpenMaterial).toHaveBeenCalledWith({ classId: CLASS_ID, materialVersionId: MATERIAL_ID }),
      );
      expect(posts(server)).toHaveLength(0);
      expect(server.unexpected).toEqual([]);
    });

    it.each([
      [403, "ACCESS_UNAVAILABLE"],
      [404, "NOT_FOUND"],
    ])("shows lost access and stays in inbox when target resolution returns %i (AC-UC15-03)", async (status, code) => {
      const REQUEST_ID = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
      const ITEM: Notification = {
        id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e",
        eventType: "SCHEDULE_CHANGE_PENDING",
        targetType: "SCHEDULE_CHANGE",
        targetId: REQUEST_ID,
        targetVersion: "1",
        createdAt: "2026-11-18T02:15:00Z",
        read: true,
      };
      server = mockApi({
        "GET /me/notifications": () => page([ITEM]),
        "GET /schedule-change-requests/{requestId}": () => problem(status, code, "Không còn quyền."),
      });
      const onOpenScheduleChange = jest.fn();
      await renderInbox("PARENT", undefined, undefined, { onOpenScheduleChange });
      await screen.findByText("Có đề xuất đổi lịch, cần bạn trả lời");

      await press("Có đề xuất đổi lịch, cần bạn trả lời, Đã đọc, 09:15 18/11/2026");

      expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
      expect(onOpenScheduleChange).not.toHaveBeenCalled();
    });

    it("retries target resolution on 5xx without re-sending markRead", async () => {
      const LOG_ID = "9c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f";
      const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
      const SESSION_ID = "00000000-0000-4000-8000-000000000002";
      const ITEM: Notification = {
        id: "0d1e2f3a-4b5c-4d6e-9f7a-8b9c0d1e2f3a",
        eventType: "LESSON_LOG_CONFIRMATION_REMINDER",
        targetType: "LESSON_LOG_VERSION",
        targetId: LOG_ID,
        targetVersion: LOG_ID,
        createdAt: "2026-11-18T02:15:00Z",
        read: false,
      };
      let lookupAttempts = 0;
      server = mockApi({
        "GET /me/notifications": () => page([ITEM]),
        "POST /notifications/{notificationId}/read": () => markedRead(ITEM),
        "GET /lesson-log-versions/{logVersionId}": () => {
          lookupAttempts += 1;
          return lookupAttempts === 1
            ? problem(503, "UNAVAILABLE", "Tạm thời lỗi")
            : json(200, {
                id: LOG_ID,
                classId: CLASS_ID,
                sessionId: SESSION_ID,
                version: 1,
                headRevision: 2,
                status: "PUBLISHED",
                reportedAttendance: "PRESENT",
                actualDuring: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
                taughtContent: "Ôn tập hằng đẳng thức.",
                professionalFeedback: "",
                nextPlan: "",
                publishedAt: "2026-11-18T13:00:00Z",
                attendanceState: "PENDING",
                eligibleForNewAiContext: false,
              });
        },
      });
      const onOpenLessonLog = jest.fn();
      await renderInbox("PARENT", undefined, undefined, { onOpenLessonLog });
      await screen.findByText("Nhắc lại: nhật ký buổi học đang chờ bạn xác nhận");

      await press("Nhắc lại: nhật ký buổi học đang chờ bạn xác nhận, Chưa đọc, 09:15 18/11/2026");

      expect(await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.")).toBeOnTheScreen();
      expect(onOpenLessonLog).not.toHaveBeenCalled();

      await press("Thử lại");

      await waitFor(() =>
        expect(onOpenLessonLog).toHaveBeenCalledWith({ classId: CLASS_ID, sessionId: SESSION_ID }),
      );
      expect(posts(server)).toHaveLength(1);
    });

    it("marks SUPPORT_CASE, SUPPORT_GRANT_REQUEST, and PRIVACY_REQUEST read then opens COM03/COM04", async () => {
      const CASE_ID = "11111111-1111-4111-8111-111111111111";
      const GRANT_REQ_ID = "22222222-2222-4222-8222-222222222222";
      const PRIVACY_ID = "33333333-3333-4333-8333-333333333333";
      const caseNote: Notification = {
        id: "44444444-4444-4444-8444-444444444441",
        eventType: "SUPPORT_CASE_UPDATED",
        targetType: "SUPPORT_CASE",
        targetId: CASE_ID,
        targetVersion: "1",
        createdAt: "2026-11-18T02:15:00Z",
        read: false,
      };
      const grantNote: Notification = {
        id: "44444444-4444-4444-8444-444444444442",
        eventType: "SUPPORT_GRANT_REQUESTED",
        targetType: "SUPPORT_GRANT_REQUEST",
        targetId: GRANT_REQ_ID,
        targetVersion: "1",
        createdAt: "2026-11-17T02:15:00Z",
        read: true,
      };
      const privacyNote: Notification = {
        id: "44444444-4444-4444-8444-444444444443",
        eventType: "PRIVACY_REQUEST_COMPLETED",
        targetType: "PRIVACY_REQUEST",
        targetId: PRIVACY_ID,
        targetVersion: "1",
        createdAt: "2026-11-16T02:15:00Z",
        read: false,
      };

      server = mockApi({
        "GET /me/notifications": () => page([caseNote, grantNote, privacyNote]),
        "POST /notifications/{notificationId}/read": (req) => {
          if (req.url.includes(caseNote.id)) return markedRead(caseNote);
          return markedRead(privacyNote);
        },
      });
      const onOpenSupportCase = jest.fn();
      const onOpenSupportGrantRequest = jest.fn();
      const onOpenPrivacyRequest = jest.fn();

      await renderInbox("TUTOR", undefined, undefined, {
        onOpenSupportCase,
        onOpenSupportGrantRequest,
        onOpenPrivacyRequest,
      });

      await screen.findByLabelText(new RegExp("Chưa đọc, 09:15 18/11/2026$"));

      await press("Bạn có thông báo mới, Chưa đọc, 09:15 18/11/2026");
      await waitFor(() => expect(onOpenSupportCase).toHaveBeenCalledWith(CASE_ID));
      expect(posts(server)).toHaveLength(1);

      await press("Bạn có thông báo mới, Đã đọc, 09:15 17/11/2026");
      expect(onOpenSupportGrantRequest).toHaveBeenCalledWith(GRANT_REQ_ID);
      expect(posts(server)).toHaveLength(1);

      await press("Bạn có thông báo mới, Chưa đọc, 09:15 16/11/2026");
      await waitFor(() => expect(onOpenPrivacyRequest).toHaveBeenCalledWith(PRIVACY_ID));
      expect(posts(server)).toHaveLength(2);
      expect(server.unexpected).toEqual([]);
    });
  });

  describe("W0-8 notification codes wording (docs/design/notification-codes.md)", () => {
    it("maps all Lát 2 event types for PARENT and lets long titles wrap at 200% text", async () => {
      const codes = [
        ["SESSION_CANCELLED", "Một buổi học đã bị hủy"],
        ["CLASS_ENDED", "Lớp học đã kết thúc"],
        ["CLASS_GOAL_PROPOSED", "Có đề xuất đổi mục tiêu lớp, cần bạn duyệt"],
        ["CLASS_GOAL_EFFECTIVE", "Mục tiêu lớp mới đã có hiệu lực"],
        ["CLASS_GOAL_REJECTED", "Đề xuất đổi mục tiêu lớp không được đồng ý"],
        ["SCHEDULE_CHANGE_PENDING", "Có đề xuất đổi lịch, cần bạn trả lời"],
        ["SCHEDULE_CHANGE_APPLIED", "Lịch học đã được đổi"],
        ["SCHEDULE_CHANGE_REJECTED", "Đề xuất đổi lịch không được đồng ý"],
        ["SCHEDULE_CHANGE_CANCELLED", "Đề xuất đổi lịch đã được rút lại"],
        ["SCHEDULE_CHANGE_EXPIRED", "Đề xuất đổi lịch đã hết hạn"],
        ["SCHEDULE_CHANGE_NOT_APPLICABLE", "Đề xuất đổi lịch không còn áp dụng được"],
        ["LESSON_LOG_PUBLISHED", "Gia sư đã gửi nhật ký buổi học, cần bạn xác nhận"],
        ["LESSON_LOG_CONFIRMATION_REMINDER", "Nhắc lại: nhật ký buổi học đang chờ bạn xác nhận"],
      ] as const;
      const items = codes.map(([eventType], index) =>
        note(`a0000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`, eventType, "2026-11-18T02:15:00Z"),
      );
      server = mockApi({ "GET /me/notifications": () => page(items) });
      await renderInbox("PARENT");

      expect(await screen.findByText(codes[0][1])).toBeOnTheScreen();
      for (const [, title] of codes) {
        expect(screen.getByText(title)).toBeOnTheScreen();
      }
      const published = screen.getByText("Gia sư đã gửi nhật ký buổi học, cần bạn xác nhận");
      expect(published).not.toHaveProp("numberOfLines");
      expect(published).not.toHaveProp("maxFontSizeMultiplier");
    });

    it("maps class, goal, and schedule-change codes for TUTOR while keeping parent-only log codes distinct", async () => {
      const items = [
        note("b0000000-0000-4000-8000-000000000001", "SESSION_CANCELLED", "2026-11-18T02:15:00Z"),
        note("b0000000-0000-4000-8000-000000000002", "CLASS_ENDED", "2026-11-18T02:15:00Z"),
        note("b0000000-0000-4000-8000-000000000003", "CLASS_GOAL_PROPOSED", "2026-11-18T02:15:00Z"),
        note("b0000000-0000-4000-8000-000000000004", "SCHEDULE_CHANGE_APPLIED", "2026-11-18T02:15:00Z"),
        note("b0000000-0000-4000-8000-000000000005", "LESSON_LOG_PUBLISHED", "2026-11-18T02:15:00Z"),
      ];
      server = mockApi({ "GET /me/notifications": () => page(items) });
      await renderInbox("TUTOR");

      expect(await screen.findByText("Một buổi học đã bị hủy")).toBeOnTheScreen();
      expect(screen.getByText("Lớp học đã kết thúc")).toBeOnTheScreen();
      expect(screen.getByText("Có đề xuất đổi mục tiêu lớp, cần bạn duyệt")).toBeOnTheScreen();
      expect(screen.getByText("Lịch học đã được đổi")).toBeOnTheScreen();
      expect(screen.getByText("Bạn có thông báo mới")).toBeOnTheScreen();
      expect(screen.queryByText("Gia sư đã gửi nhật ký buổi học, cần bạn xác nhận")).toBeNull();
    });
  });

  describe("v2 layout, grouping, filters, and mark all read (FK-16)", () => {
    it("groups notifications into HÔM NAY and TRƯỚC ĐÓ, filters by unread/offer/class, and marks all unread read", async () => {
      const TODAY = new Date("2026-11-18T08:00:00Z");
      const todayOffer = note("10000000-0000-4000-8000-000000000001", "OFFER_REJECTED", "2026-11-18T02:15:00Z");
      const earlierClass = note("10000000-0000-4000-8000-000000000002", "CLASS_CREATED", "2026-11-17T14:02:00Z");
      const earlierRead = note("10000000-0000-4000-8000-000000000003", "OFFER_EXPIRED", "2026-11-15T11:00:00Z", true);

      server = mockApi({
        "GET /me/notifications": () => page([todayOffer, earlierClass, earlierRead]),
        "POST /notifications/{notificationId}/read": (req) => {
          if (req.url.includes(todayOffer.id)) return markedRead(todayOffer);
          return markedRead(earlierClass);
        },
      });
      await renderScreen(<NotificationsScreen role="PARENT" now={TODAY} />, { session: fakeSession("PARENT") });

      expect(await screen.findByRole("header", { name: "Hôm nay" })).toBeOnTheScreen();
      expect(screen.getByRole("header", { name: "Trước đó" })).toBeOnTheScreen();
      expect(screen.getByText("1 mới")).toBeOnTheScreen();
      expect(screen.getByText("09:15")).toBeOnTheScreen();
      assertMobileA11y();

      const pressTab = (name: string) => act(async () => fireEvent.press(screen.getByRole("tab", { name })));
      await pressTab("Đề nghị");
      expect(screen.getByText("Gia sư đã trả lời đề nghị của bạn")).toBeOnTheScreen();
      expect(screen.queryByText("Lớp học đã được chốt")).toBeNull();

      await pressTab("Chưa đọc (2)");
      expect(screen.getByText("Lớp học đã được chốt")).toBeOnTheScreen();
      expect(screen.queryByText("Một đề nghị của bạn đã hết hạn")).toBeNull();

      await pressTab("Tất cả");
      await press("Đánh dấu đã đọc");
      await waitFor(() => expect(posts(server)).toHaveLength(2));
      expect(screen.queryByRole("button", { name: "Đánh dấu đã đọc" })).toBeNull();
    });
  });
});
