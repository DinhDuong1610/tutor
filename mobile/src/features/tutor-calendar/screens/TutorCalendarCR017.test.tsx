import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { CalendarWindow } from "@/features/calendar/weekly";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import { TutorCalendarScreen } from "./TutorCalendarScreen";

const NOW = () => new Date("2026-11-18T11:00:00Z"); // 18:00 18/11/2026 VN

const MONDAY_EVENING: CalendarWindow[] = [
  { start: "2026-11-23T11:00:00Z", end: "2026-11-23T13:00:00Z", kind: "AVAILABLE" },
];

function calendarResponse(revision: number, windows: CalendarWindow[], confirmedAt?: string | null) {
  return new Response(
    JSON.stringify({
      id: "11111111-1111-4111-8111-111111111111",
      version: revision,
      timezone: "Asia/Ho_Chi_Minh",
      windows,
      ...(confirmedAt !== undefined ? { confirmedAt } : {}),
    }),
    { status: 200, headers: { "Content-Type": "application/json", ETag: `"${revision}"` } },
  );
}

const press = (name: string) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const posts = (server: ReturnType<typeof mockApi>) => server.requests.filter((r) => r.method === "POST");

describe("CR-017 GS04 tutor availability confirmation", () => {
  it("confirms saved calendar without fabricating date when GET has no confirmedAt, then shows confirmedAt", async () => {
    const server = mockApi({
      "GET /me/tutor-calendar": () => calendarResponse(3, MONDAY_EVENING),
      "POST /me/tutor-calendar/confirmation": () =>
        json(200, { confirmedAt: "2026-11-18T11:00:00Z" }),
    });

    await renderScreen(<TutorCalendarScreen onBack={jest.fn()} now={NOW} />, {
      session: fakeSession("TUTOR"),
    });

    expect(await screen.findByText("Lịch còn đúng không?")).toBeOnTheScreen();
    expect(screen.getByText("Chưa rõ ngày xác nhận cuối.")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Quá 30 ngày không xác nhận hoặc lưu lại lịch, bạn tạm không được gợi ý cho phụ huynh. Lưu lịch cũng tính là xác nhận.",
      ),
    ).toBeOnTheScreen();
    assertMobileA11y();

    await press("Xác nhận lịch còn đúng");

    expect(await screen.findByText("Đã xác nhận lịch.")).toBeOnTheScreen();
    expect(screen.getByText("Xác nhận lần cuối: 18/11/2026 · Hôm nay")).toBeOnTheScreen();
    const confirmPosts = posts(server);
    expect(confirmPosts).toHaveLength(1);
    expect(confirmPosts[0].headers.get("Idempotency-Key")).toMatch(/^[0-9a-f]{32}$/);
  });

  it("shows days-ago warning when confirmedAt is > 23 days old and retries 503 with same Idempotency-Key (INV-20)", async () => {
    let attempts = 0;
    const server = mockApi({
      "GET /me/tutor-calendar": () =>
        calendarResponse(3, MONDAY_EVENING, "2026-10-24T11:00:00Z"), // 25 days before 2026-11-18
      "POST /me/tutor-calendar/confirmation": () => {
        attempts += 1;
        return attempts === 1
          ? problem(503, "SERVICE_UNAVAILABLE", "Hệ thống đang bận.")
          : json(200, { confirmedAt: "2026-11-18T11:00:00Z" });
      },
    });

    await renderScreen(<TutorCalendarScreen onBack={jest.fn()} now={NOW} />, {
      session: fakeSession("TUTOR"),
    });

    expect(await screen.findByText("Xác nhận lần cuối: 24/10/2026 · 25 ngày trước")).toBeOnTheScreen();

    await press("Xác nhận lịch còn đúng");
    expect(
      await screen.findByText("Chưa rõ kết quả. Yêu cầu có thể đã được ghi nhận. Thử lại sẽ không tạo bản trùng."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Xác nhận lịch còn đúng" })).toBeDisabled();

    await press("Thử lại");
    expect(await screen.findByText("Đã xác nhận lịch.")).toBeOnTheScreen();
    expect(screen.getByText("Xác nhận lần cuối: 18/11/2026 · Hôm nay")).toBeOnTheScreen();

    const [first, second] = posts(server);
    expect(second.headers.get("Idempotency-Key")).toBe(first.headers.get("Idempotency-Key"));
  });

  it("hides confirmation card when tutor has never saved a calendar (404)", async () => {
    mockApi({
      "GET /me/tutor-calendar": () => problem(404, "TUTOR_CALENDAR_NOT_FOUND", "Chưa có lịch."),
    });

    await renderScreen(<TutorCalendarScreen onBack={jest.fn()} now={NOW} />, {
      session: fakeSession("TUTOR"),
    });

    await screen.findByRole("header", { name: "Chọn ngày mở lớp" });
    expect(screen.queryByText("Lịch còn đúng không?")).toBeNull();
  });

  it("updating and saving calendar reads real confirmedAt from EffectiveCalendar without fabricating now()", async () => {
    mockApi({
      "GET /me/tutor-calendar": () => calendarResponse(3, MONDAY_EVENING, "2026-10-24T11:00:00Z"),
      "PUT /me/tutor-calendar": async (request) =>
        calendarResponse(4, (await request.clone().json()).windows, "2026-11-17T11:00:00Z"),
    });

    await renderScreen(<TutorCalendarScreen onBack={jest.fn()} now={NOW} />, {
      session: fakeSession("TUTOR"),
    });

    expect(await screen.findByText("Xác nhận lần cuối: 24/10/2026 · 25 ngày trước")).toBeOnTheScreen();

    // Add one time slot on Thứ 3 via WeekAvailability
    const addTuesday = screen.queryByRole("button", { name: "Thêm giờ, Thứ 3" }) ?? screen.getByRole("checkbox", { name: /^Thứ 3,/ });
    await act(async () => fireEvent.press(addTuesday));
    await act(async () => fireEvent.changeText(screen.getByLabelText("Từ"), "18:00"));
    await act(async () => fireEvent.changeText(screen.getByLabelText("Đến"), "20:00"));
    await press("Thêm khung giờ");

    await press("Xem lại");
    await press("Xác nhận lịch rảnh");

    await waitFor(() =>
      expect(screen.getByText("Xác nhận lần cuối: 17/11/2026 · 1 ngày trước")).toBeOnTheScreen(),
    );
  });

  it("shows unknown confirmation text when GET returns confirmedAt: null and does not fabricate when PUT omits it", async () => {
    mockApi({
      "GET /me/tutor-calendar": () => calendarResponse(3, MONDAY_EVENING, null),
      "PUT /me/tutor-calendar": async (request) =>
        calendarResponse(4, (await request.clone().json()).windows, null),
    });

    await renderScreen(<TutorCalendarScreen onBack={jest.fn()} now={NOW} />, {
      session: fakeSession("TUTOR"),
    });

    expect(await screen.findByText("Chưa rõ ngày xác nhận cuối.")).toBeOnTheScreen();

    const addTuesday = screen.queryByRole("button", { name: "Thêm giờ, Thứ 3" }) ?? screen.getByRole("checkbox", { name: /^Thứ 3,/ });
    await act(async () => fireEvent.press(addTuesday));
    await act(async () => fireEvent.changeText(screen.getByLabelText("Từ"), "18:00"));
    await act(async () => fireEvent.changeText(screen.getByLabelText("Đến"), "20:00"));
    await press("Thêm khung giờ");

    await press("Xem lại");
    await press("Xác nhận lịch rảnh");

    expect(await screen.findByText("Đã xác nhận lịch rảnh. Phụ huynh tìm gia sư sẽ thấy các giờ này.")).toBeOnTheScreen();
    expect(screen.getByText("Chưa rõ ngày xác nhận cuối.")).toBeOnTheScreen();
  });
});
