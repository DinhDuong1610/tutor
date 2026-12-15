import { act, fireEvent, screen } from "@testing-library/react-native";
import { SelectedStudentProvider } from "@/features/students/selection";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { ChangeRequest } from "../labels";
import type { Session } from "../weeks";
import { ScheduleChangesScreen } from "./ScheduleChangesScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const TUTOR_ID = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const NGOC = { id: "1c8d5a4f-3b62-4b9f-8b54-7e2a1d3c0f21", displayName: "Bảo Ngọc", grade: 8, revision: 1, shortGoal: "" };
const SESSION_1_ID = "00000000-0000-4000-8000-000000000001";
const REQ_PENDING_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const REQ_APPLIED_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";

const CLASS = {
  id: CLASS_ID,
  studentId: MINH.id,
  studentDisplayName: "Minh An",
  tutorId: TUTOR_ID,
  revision: 1,
  state: "ACTIVE",
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức.",
};

const SESSION_1: Session = {
  id: SESSION_1_ID,
  classId: CLASS_ID,
  ordinal: 1,
  revision: 1,
  resultState: "UPCOMING",
  makeupForId: null,
  state: "SCHEDULED",
  during: { start: "2026-11-25T11:00:00Z", end: "2026-11-25T12:30:00Z" },
};

const PENDING_REQ: ChangeRequest = {
  id: REQ_PENDING_ID,
  classId: CLASS_ID,
  originalSessionId: SESSION_1_ID,
  kind: "RESCHEDULE",
  revision: 1,
  proposerId: TUTOR_ID,
  proposedDuring: { start: "2026-11-27T11:00:00Z", end: "2026-11-27T12:30:00Z" },
  reason: "Xin dời sang tối Thứ 6 do lịch họp chuyên môn.",
  state: "PENDING",
  expiresAt: "2026-11-24T11:00:00Z",
  resultSessionId: null,
  failureCode: null,
};

const APPLIED_REQ: ChangeRequest = {
  ...PENDING_REQ,
  id: REQ_APPLIED_ID,
  kind: "MAKEUP",
  state: "APPLIED",
  reason: "Học bù buổi nghỉ thứ 2.",
  resultSessionId: "00000000-0000-4000-8000-000000000009",
};

const NOW = () => new Date("2026-11-22T11:00:00Z");
const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const page = (items: unknown[], nextCursor: string | null = null) => json(200, { items, nextCursor });

describe("CL03 Danh sách đề nghị đổi, hủy và học bù", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  async function renderParent() {
    const handlers = {
      onBack: jest.fn(),
      onOpenRequest: jest.fn(),
      onOpenSessions: jest.fn(),
      onOtherChild: jest.fn(),
      onManageStudents: jest.fn(),
    };
    await renderScreen(
      <SelectedStudentProvider>
        <ScheduleChangesScreen classId={CLASS_ID} role="PARENT" now={NOW} {...handlers} />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );
    return handlers;
  }

  it("shows pending filter by default, switches to all, paginates with cursor, and opens detail", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([SESSION_1]),
      "GET /students": () => page([MINH, NGOC]),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /classes/{classId}/schedule-change-requests": (req) =>
        new URL(req.url).searchParams.get("cursor") === "c1"
          ? page([APPLIED_REQ])
          : page([PENDING_REQ], "c1"),
    });
    const { onOpenRequest } = await renderParent();

    expect(await screen.findByText("Đang chờ phản hồi")).toBeOnTheScreen();
    expect(screen.getByText("Lịch cũ đang giữ")).toBeOnTheScreen();
    expect(screen.getByText("Buổi gốc: Buổi 1 · Thứ 4, 25/11/2026, 18:00–19:30")).toBeOnTheScreen();
    expect(screen.getByText("Đề xuất mới: Thứ 6, 27/11/2026, 18:00–19:30")).toBeOnTheScreen();
    expect(screen.getByText("Hết hạn lúc 18:00 24/11/2026 (còn 2 ngày)")).toBeOnTheScreen();
    expect(screen.queryByText("Đã áp dụng")).toBeNull();

    await press("Xem thêm");
    expect(await screen.findByText("Xin dời sang tối Thứ 6 do lịch họp chuyên môn.")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Tất cả" })));
    expect(await screen.findByText("Đã áp dụng")).toBeOnTheScreen();
    expect(screen.getByText("Học bù")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getAllByRole("button", { name: "Xem chi tiết ›" })[0]));
    expect(onOpenRequest).toHaveBeenCalledWith(REQ_PENDING_ID);
  });

  it("shows empty state when class has no requests and lets user open sessions", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([SESSION_1]),
      "GET /students": () => page([MINH]),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /classes/{classId}/schedule-change-requests": () => page([]),
    });
    const { onOpenSessions } = await renderParent();

    expect(await screen.findByText("Hiện không có đề nghị nào đang chờ phản hồi.")).toBeOnTheScreen();
    await press("Xem tất cả");
    expect(await screen.findByText("Lớp chưa có đề nghị đổi lịch hoặc học bù nào.")).toBeOnTheScreen();
    assertMobileA11y();
    await press("Mở lịch lớp");
    expect(onOpenSessions).toHaveBeenCalledWith(CLASS_ID);
  });

  it("U5 keeps APPLIED requests in All and pagination reachable when the pending tab has no matches", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([SESSION_1]),
      "GET /students": () => page([MINH]),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /classes/{classId}/schedule-change-requests": (req) =>
        new URL(req.url).searchParams.get("cursor") === "c1"
          ? page([{ ...APPLIED_REQ, id: REQ_PENDING_ID, reason: "Đề nghị đã áp dụng thứ hai." }])
          : page([APPLIED_REQ], "c1"),
    });
    await renderParent();
    expect(await screen.findByText("Hiện không có đề nghị nào đang chờ phản hồi.")).toBeOnTheScreen();
    expect(screen.queryByText("Lớp chưa có đề nghị đổi lịch hoặc học bù nào.")).toBeNull();
    await press("Xem thêm");
    await press("Xem tất cả");
    expect(await screen.findByText("Đề nghị đã áp dụng thứ hai.")).toBeOnTheScreen();
    expect(screen.getAllByText("Đã áp dụng")).toHaveLength(2);
    expect(screen.getAllByText("Đề xuất mới: Thứ 6, 27/11/2026, 18:00–19:30")).toHaveLength(2);
    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Chờ phản hồi" })));
    expect(screen.queryByText("Đã áp dụng")).toBeNull();
    expect(screen.getByText("Hiện không có đề nghị nào đang chờ phản hồi.")).toBeOnTheScreen();
  });

  it("FK-16 has no student switcher and handles 403 lost access", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([SESSION_1]),
      "GET /students": () => page([MINH, NGOC]),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /classes/{classId}/schedule-change-requests": () => page([PENDING_REQ]),
    });
    const { onOtherChild } = await renderParent();
    await screen.findByText("Đang chờ phản hồi");

    expect(screen.queryByRole("button", { name: /Đổi con/ })).toBeNull();
    expect(onOtherChild).not.toHaveBeenCalled();

    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/sessions": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /students": () => page([MINH]),
      "GET /classes/{classId}/schedule-change-requests": () => problem(403, "FORBIDDEN", "Không có quyền."),
    });
    await renderParent();
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });

  it("lets a 500-char reason wrap without clipping at 200% font size", async () => {
    const longReason = "Lý do đổi lịch chi tiết rất dài. ".repeat(14).trim();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([SESSION_1]),
      "GET /classes/{classId}/schedule-change-requests": () => page([{ ...PENDING_REQ, reason: longReason }]),
    });
    await renderScreen(
      <ScheduleChangesScreen classId={CLASS_ID} role="TUTOR" now={NOW} onBack={jest.fn()} onOpenRequest={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    const text = await screen.findByText(longReason);
    expect(text).not.toHaveProp("numberOfLines");
    expect(text).not.toHaveProp("maxFontSizeMultiplier");
  });
});
