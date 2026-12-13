import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { SelectedStudentProvider } from "@/features/students/selection";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { ChangeRequest } from "../labels";
import type { Session } from "../weeks";
import { ScheduleChangeDetailScreen } from "./ScheduleChangeDetailScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const PARENT_ID = "00000000-0000-4000-8000-0000000000a1";
const TUTOR_ID = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const SESSION_ID = "00000000-0000-4000-8000-000000000001";
const REQUEST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";

const CLASS = {
  id: CLASS_ID,
  studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
  studentDisplayName: "Minh An",
  tutorId: TUTOR_ID,
  revision: 1,
  state: "ACTIVE",
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức.",
};

const SESSION: Session = {
  id: SESSION_ID,
  classId: CLASS_ID,
  ordinal: 1,
  revision: 1,
  resultState: "UPCOMING",
  makeupForId: null,
  state: "SCHEDULED",
  during: { start: "2026-11-25T11:00:00Z", end: "2026-11-25T12:30:00Z" },
};

const makeReq = (overrides: Partial<ChangeRequest> = {}): ChangeRequest => ({
  id: REQUEST_ID,
  classId: CLASS_ID,
  originalSessionId: SESSION_ID,
  kind: "RESCHEDULE",
  revision: 1,
  proposerId: TUTOR_ID,
  proposedDuring: { start: "2026-11-27T11:00:00Z", end: "2026-11-27T12:30:00Z" },
  reason: "Xin dời sang tối Thứ 6.",
  state: "PENDING",
  expiresAt: "2026-11-24T11:00:00Z",
  resultSessionId: null,
  failureCode: null,
  ...overrides,
});

const withEtag = (status: number, body: unknown, etag = '"1"') =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ETag: etag } });
const NOW = () => new Date("2026-11-22T11:00:00Z");
const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const pressConfirmInSheet = (name: string | RegExp) =>
  act(async () => {
    const matches = screen.getAllByRole("button", { name });
    fireEvent.press(matches[matches.length - 1]);
  });

describe("CL03 Chi tiết & phản hồi đề nghị", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("counterparty accepts a pending request via ConfirmSheet and updates to APPLIED", async () => {
    let reqState: ChangeRequest = makeReq();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [{ id: CLASS.studentId, displayName: "Minh An", grade: 8 }], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /schedule-change-requests/{requestId}": () => withEtag(200, reqState, `"${reqState.revision}"`),
      "POST /schedule-change-requests/{requestId}/accept": async (req) => {
        expect(req.headers.get("If-Match")).toBe('"1"');
        expect(await req.json()).toEqual({ acceptUnchanged: true });
        reqState = { ...reqState, state: "APPLIED", revision: 2, resultSessionId: SESSION_ID };
        return withEtag(200, reqState, '"2"');
      },
    });
    const onOpenSessions = jest.fn();
    await renderScreen(
      <SelectedStudentProvider>
        <ScheduleChangeDetailScreen
          classId={CLASS_ID}
          requestId={REQUEST_ID}
          role="PARENT"
          now={NOW}
          onBack={jest.fn()}
          onOpenSessions={onOpenSessions}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT", { accountId: PARENT_ID }) },
    );

    expect(await screen.findByText("Chi tiết đề nghị đổi lịch")).toBeOnTheScreen();
    expect(screen.getByText("Đang chờ phản hồi")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Rút đề nghị" })).toBeNull();

    await press("Chấp thuận đề nghị");
    expect(await screen.findByRole("header", { name: "Chấp thuận đề nghị đổi lịch?" })).toBeOnTheScreen();
    await pressConfirmInSheet("Chấp thuận đề nghị");

    expect(await screen.findByText("Đã áp dụng lịch học mới.")).toBeOnTheScreen();
    await press("Xem lịch lớp ›");
    expect(onOpenSessions).toHaveBeenCalledWith(CLASS_ID);
  });

  it("handles SCHEDULE_CONFLICT on accept keeping original schedule and offering another time", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /schedule-change-requests/{requestId}": () => withEtag(200, makeReq(), '"1"'),
      "POST /schedule-change-requests/{requestId}/accept": () =>
        problem(409, "SCHEDULE_CONFLICT", "Khung giờ này trùng lịch."),
    });
    const onProposeAnother = jest.fn();
    await renderScreen(
      <ScheduleChangeDetailScreen
        classId={CLASS_ID}
        requestId={REQUEST_ID}
        role="TUTOR"
        now={NOW}
        onBack={jest.fn()}
        onProposeAnother={onProposeAnother}
      />,
      { session: fakeSession("TUTOR", { accountId: PARENT_ID }) },
    );

    await screen.findByRole("button", { name: "Chấp thuận đề nghị" });
    await press("Chấp thuận đề nghị");
    await pressConfirmInSheet("Chấp thuận đề nghị");

    expect(
      await screen.findByText(
        "Chưa áp dụng được lịch mới: khung giờ này trùng lịch của gia sư hoặc học sinh. Lịch buổi cũ vẫn giữ nguyên.",
      ),
    ).toBeOnTheScreen();
    await press("Chọn giờ khác");
    expect(onProposeAnother).toHaveBeenCalledWith(SESSION_ID);
  });

  it("counterparty rejects with required reason and handles 412 preserving reason", async () => {
    let revision = 1;
    let reqState = makeReq();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /schedule-change-requests/{requestId}": () => withEtag(200, reqState, `"${revision}"`),
      "POST /schedule-change-requests/{requestId}/reject": async (req) => {
        if (req.headers.get("If-Match") !== '"2"') {
          revision = 2;
          return problem(412, "VERSION_CONFLICT", "Phiên bản đã thay đổi.");
        }
        const body = (await req.json()) as { reason: string };
        reqState = { ...reqState, state: "REJECTED", revision: 3 };
        expect(body.reason).toBe("Khung giờ này con có lịch học thêm.");
        return withEtag(200, reqState, '"3"');
      },
    });
    await renderScreen(
      <ScheduleChangeDetailScreen classId={CLASS_ID} requestId={REQUEST_ID} role="TUTOR" now={NOW} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR", { accountId: PARENT_ID }) },
    );

    await screen.findByRole("button", { name: "Từ chối đề nghị" });
    await press("Từ chối đề nghị");
    await fireEvent.changeText(screen.getByLabelText("Lý do từ chối (1–500 ký tự)"), "Khung giờ này con có lịch học thêm.");
    await press("Gửi từ chối");

    expect(
      await screen.findByText("Lịch buổi học hoặc đề nghị đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Lý do từ chối (1–500 ký tự)")).toHaveProp("value", "Khung giờ này con có lịch học thêm.");

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Gửi từ chối" })).toBeEnabled());
    await press("Gửi từ chối");
    expect(await screen.findByText("Đã từ chối đề nghị.")).toBeOnTheScreen();
  });

  it("proposer withdraws own pending request with ConfirmSheet and never shows accept/reject", async () => {
    let reqState = makeReq({ proposerId: TUTOR_ID });
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /schedule-change-requests/{requestId}": () => withEtag(200, reqState, '"1"'),
      "POST /schedule-change-requests/{requestId}/cancel": async (req) => {
        expect(req.headers.get("If-Match")).toBe('"1"');
        expect(await req.json()).toEqual({ reason: "Đã sắp xếp lại lịch cá nhân." });
        reqState = { ...reqState, state: "CANCELLED", revision: 2 };
        return withEtag(200, reqState, '"2"');
      },
    });
    await renderScreen(
      <ScheduleChangeDetailScreen classId={CLASS_ID} requestId={REQUEST_ID} role="TUTOR" now={NOW} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR", { accountId: TUTOR_ID }) },
    );

    expect(await screen.findByLabelText("Lý do rút đề nghị (1–500 ký tự)")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Chấp thuận đề nghị" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Từ chối đề nghị" })).toBeNull();

    await fireEvent.changeText(screen.getByLabelText("Lý do rút đề nghị (1–500 ký tự)"), "Đã sắp xếp lại lịch cá nhân.");
    await press("Rút đề nghị");
    await press("Xác nhận rút đề nghị");

    expect(await screen.findByText("Đã rút đề nghị.")).toBeOnTheScreen();
  });

  it("never displays schedule success when accept returns NOT_APPLICABLE or EXPIRED", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /schedule-change-requests/{requestId}": () => withEtag(200, makeReq(), '"1"'),
      "POST /schedule-change-requests/{requestId}/accept": () =>
        withEtag(200, makeReq({ state: "NOT_APPLICABLE", failureCode: "SESSION_CHANGED", revision: 2 }), '"2"'),
    });
    await renderScreen(
      <ScheduleChangeDetailScreen classId={CLASS_ID} requestId={REQUEST_ID} role="TUTOR" now={NOW} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR", { accountId: PARENT_ID }) },
    );

    await screen.findByRole("button", { name: "Chấp thuận đề nghị" });
    await press("Chấp thuận đề nghị");
    await pressConfirmInSheet("Chấp thuận đề nghị");

    expect(await screen.findByText(/Đề nghị này đã hết hạn hoặc không còn hiệu lực/)).toBeOnTheScreen();
    expect(screen.queryByText("Đã áp dụng lịch học mới.")).toBeNull();
  });

  it("shows lost access (404) when request does not belong to user", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /schedule-change-requests/{requestId}": () => problem(404, "SCHEDULE_CHANGE_NOT_FOUND", "Không tìm thấy."),
    });
    await renderScreen(
      <ScheduleChangeDetailScreen classId={CLASS_ID} requestId={REQUEST_ID} role="TUTOR" now={NOW} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR", { accountId: TUTOR_ID }) },
    );
    expect(await screen.findByText("Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.")).toBeOnTheScreen();
  });
});
