import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { SelectedStudentProvider } from "@/features/students/selection";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Session } from "../weeks";
import { SessionChangeScreen } from "./SessionChangeScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const TUTOR_ID = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const SESSION_ID = "00000000-0000-4000-8000-000000000001";
const REQUEST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };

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

const makeSession = (overrides: Partial<Session> = {}): Session => ({
  id: SESSION_ID,
  classId: CLASS_ID,
  ordinal: 1,
  revision: 2,
  resultState: "UPCOMING",
  makeupForId: null,
  state: "SCHEDULED",
  during: { start: "2026-11-25T11:00:00Z", end: "2026-11-25T12:30:00Z" },
  ...overrides,
});

const withEtag = (status: number, body: unknown, etag = '"1"') =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ETag: etag } });

const NOW = () => new Date("2026-11-22T03:00:00Z"); // 10:00 VN on 22/11/2026
const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const page = (items: unknown[], nextCursor: string | null = null) => json(200, { items, nextCursor });

describe("CL03 Đổi lịch và học bù (RescheduleScreen)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  async function renderParent(session: Session = makeSession(), now = NOW) {
    const handlers = {
      onBack: jest.fn(),
      onProposed: jest.fn(),
      onCancelled: jest.fn(),
      onOtherChild: jest.fn(),
      onManageStudents: jest.fn(),
    };
    await renderScreen(
      <SelectedStudentProvider>
        <SessionChangeScreen classId={CLASS_ID} sessionId={session.id} role="PARENT" now={now} {...handlers} />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );
    return handlers;
  }

  it("proposes RESCHEDULE for a future SCHEDULED session keeping duration and sending If-Match + Idempotency-Key", async () => {
    let sentBody: unknown = null;
    let sentIfMatch: string | null = null;
    let sentIdem = "";

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([makeSession()]),
      "GET /students": () => page([MINH]),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "POST /classes/{classId}/schedule-change-requests": async (req) => {
        sentIfMatch = req.headers.get("If-Match");
        sentIdem = req.headers.get("Idempotency-Key") ?? "";
        sentBody = await req.json();
        return withEtag(201, {
          id: REQUEST_ID,
          classId: CLASS_ID,
          originalSessionId: SESSION_ID,
          kind: "RESCHEDULE",
          revision: 1,
          proposerId: "00000000-0000-4000-8000-0000000000a1",
          proposedDuring: (sentBody as { proposedDuring: unknown }).proposedDuring,
          reason: "Bận lịch kiểm tra trên trường.",
          state: "PENDING",
          expiresAt: "2026-11-24T03:00:00Z",
          resultSessionId: null,
          failureCode: null,
        });
      },
    });
    const { onProposed } = await renderParent();

    await screen.findByText(/Lịch buổi cũ vẫn giữ nguyên/);
    await fireEvent.changeText(screen.getByLabelText("Ngày học mới"), "27/11/2026");
    await fireEvent.changeText(screen.getByLabelText("Giờ bắt đầu mới (24 giờ)"), "23:00");
    // Midnight-crossing preview (23:00 + 90m -> 00:30 next day)
    expect(await screen.findByText(/Giờ mới: Thứ 6, 27\/11\/2026, 23:00 – 00:30 28\/11\/2026 \(90 phút\)\./)).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Lý do (1–500 ký tự)"), "Bận lịch kiểm tra trên trường.");
    await press("Gửi đề nghị đổi lịch");

    expect(await screen.findByText("Đã gửi đề nghị đổi lịch.")).toBeOnTheScreen();
    expect(onProposed).toHaveBeenCalledWith(REQUEST_ID);
    expect(sentIfMatch).toBe('"2"');
    expect(sentIdem.length).toBeGreaterThanOrEqual(16);
    expect(sentBody).toEqual({
      kind: "RESCHEDULE",
      originalSessionId: SESSION_ID,
      proposedDuring: { start: "2026-11-27T16:00:00Z", end: "2026-11-27T17:30:00Z" },
      reason: "Bận lịch kiểm tra trên trường.",
      originalSessionRevision: 2,
    });
  });

  it("AC-UC08-04 proposes MAKEUP for a CANCELLED or ABSENT session", async () => {
    let sentKind: string | undefined;
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([makeSession({ state: "CANCELLED" })]),
      "POST /classes/{classId}/schedule-change-requests": async (req) => {
        const body = (await req.json()) as { kind: string; proposedDuring: unknown };
        sentKind = body.kind;
        return withEtag(201, {
          id: REQUEST_ID,
          classId: CLASS_ID,
          originalSessionId: SESSION_ID,
          kind: "MAKEUP",
          revision: 1,
          proposerId: "00000000-0000-4000-8000-0000000000a1",
          proposedDuring: body.proposedDuring,
          reason: "Học bù buổi đã hủy.",
          state: "PENDING",
          expiresAt: "2026-11-24T03:00:00Z",
          resultSessionId: null,
          failureCode: null,
        });
      },
    });
    await renderScreen(
      <SessionChangeScreen classId={CLASS_ID} sessionId={SESSION_ID} role="TUTOR" now={NOW} onBack={jest.fn()} onProposed={jest.fn()} onCancelled={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByRole("tab", { name: "Đề nghị học bù" })).toBeSelected();
    await fireEvent.changeText(screen.getByLabelText("Ngày học mới"), "28/11/2026");
    await fireEvent.changeText(screen.getByLabelText("Giờ bắt đầu mới (24 giờ)"), "19:00");
    await fireEvent.changeText(screen.getByLabelText("Lý do (1–500 ký tự)"), "Học bù buổi đã hủy.");
    await press("Gửi đề nghị học bù");

    expect(await screen.findByText("Đã gửi đề nghị học bù.")).toBeOnTheScreen();
    expect(sentKind).toBe("MAKEUP");
  });

  it("blocks reschedule/cancel form when the session has already started or completed", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () =>
        page([makeSession({ during: { start: "2026-11-20T11:00:00Z", end: "2026-11-20T12:30:00Z" } })]),
      "GET /students": () => page([MINH]),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
    });
    await renderParent();

    expect(
      await screen.findByText("Buổi học đã đến giờ bắt đầu nên không thể đổi hoặc hủy lịch kế hoạch."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Gửi đề nghị đổi lịch" })).toBeNull();
  });

  it("INV-23 handles 412 stale version keeping typed inputs and recovers after Tải lại", async () => {
    let revision = 2;
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([makeSession({ revision })]),
      "GET /students": () => page([MINH]),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "POST /classes/{classId}/schedule-change-requests": (req) => {
        if (req.headers.get("If-Match") !== '"3"') {
          revision = 3;
          return problem(412, "VERSION_CONFLICT", "Phiên bản đã thay đổi.");
        }
        return withEtag(201, {
          id: REQUEST_ID,
          classId: CLASS_ID,
          originalSessionId: SESSION_ID,
          kind: "RESCHEDULE",
          revision: 1,
          proposerId: "00000000-0000-4000-8000-0000000000a1",
          proposedDuring: { start: "2026-11-27T11:00:00Z", end: "2026-11-27T12:30:00Z" },
          reason: "Xin dời sang tối Thứ 6.",
          state: "PENDING",
          expiresAt: "2026-11-24T03:00:00Z",
          resultSessionId: null,
          failureCode: null,
        });
      },
    });
    await renderParent();
    await screen.findByLabelText("Ngày học mới");

    await fireEvent.changeText(screen.getByLabelText("Ngày học mới"), "27/11/2026");
    await fireEvent.changeText(screen.getByLabelText("Giờ bắt đầu mới (24 giờ)"), "18:00");
    await fireEvent.changeText(screen.getByLabelText("Lý do (1–500 ký tự)"), "Xin dời sang tối Thứ 6.");
    await press("Gửi đề nghị đổi lịch");

    expect(
      await screen.findByText("Lịch buổi học hoặc đề nghị đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Lý do (1–500 ký tự)")).toHaveProp("value", "Xin dời sang tối Thứ 6.");
    expect(screen.getByRole("button", { name: "Gửi đề nghị đổi lịch" })).toBeDisabled();

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Gửi đề nghị đổi lịch" })).toBeEnabled());
    await press("Gửi đề nghị đổi lịch");
    expect(await screen.findByText("Đã gửi đề nghị đổi lịch.")).toBeOnTheScreen();
  });

  it("shows 403 lost access and lets labels wrap at 200% font size", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/sessions": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /students": () => page([MINH]),
    });
    await renderParent();
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();

    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([makeSession()]),
    });
    await renderScreen(
      <SessionChangeScreen classId={CLASS_ID} sessionId={SESSION_ID} role="TUTOR" now={NOW} onBack={jest.fn()} onProposed={jest.fn()} onCancelled={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );
    const title = await screen.findByText("Thay đổi buổi học");
    expect(title).not.toHaveProp("numberOfLines");
    expect(title).not.toHaveProp("maxFontSizeMultiplier");
  });
});
