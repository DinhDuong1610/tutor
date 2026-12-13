import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { SelectedStudentProvider } from "@/features/students/selection";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Session } from "../weeks";
import { EndClassScreen } from "./EndClassScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const TUTOR_ID = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };

const makeClass = (revision = 1, state: "WAITING" | "ACTIVE" | "ENDED" = "ACTIVE") => ({
  id: CLASS_ID,
  studentId: MINH.id,
  studentDisplayName: "Minh An",
  tutorId: TUTOR_ID,
  revision,
  state,
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức.",
});

const SESSIONS: Session[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    classId: CLASS_ID,
    ordinal: 1,
    revision: 1,
    resultState: "UPCOMING",
    makeupForId: null,
    state: "COMPLETED",
    during: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    classId: CLASS_ID,
    ordinal: 2,
    revision: 1,
    resultState: "UPCOMING",
    makeupForId: null,
    state: "SCHEDULED",
    during: { start: "2026-11-25T11:00:00Z", end: "2026-11-25T12:30:00Z" },
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    classId: CLASS_ID,
    ordinal: 3,
    revision: 1,
    resultState: "UPCOMING",
    makeupForId: null,
    state: "SCHEDULED",
    during: { start: "2026-11-30T11:00:00Z", end: "2026-11-30T12:30:00Z" },
  },
];

const withEtag = (status: number, body: unknown, etag = '"1"') =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ETag: etag } });
const NOW = () => new Date("2026-11-22T03:00:00Z");
const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));

describe("CL01 Kết thúc lớp (EndClassScreen)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("AC-UC08-03 shows future session impact, confirms via ConfirmSheet, and renders EndResult readUntil", async () => {
    let sentIfMatch: string | null = null;
    server = mockApi({
      "GET /classes/{classId}": () => withEtag(200, makeClass(2), '"2"'),
      "GET /classes/{classId}/sessions": () => json(200, { items: SESSIONS, nextCursor: null }),
      "POST /classes/{classId}/end": async (req) => {
        sentIfMatch = req.headers.get("If-Match");
        expect(await req.json()).toEqual({ reason: "Hoàn thành kế hoạch ôn thi sớm." });
        return json(200, {
          classId: CLASS_ID,
          state: "ENDED",
          endedAt: "2026-11-22T03:05:00Z",
          classRevision: 3,
          cancelledFutureSessions: 2,
          readUntil: "2027-02-20T03:05:00Z",
          aiAllowed: false,
        });
      },
    });
    const onDone = jest.fn();
    await renderScreen(
      <EndClassScreen classId={CLASS_ID} role="TUTOR" now={NOW} onBack={jest.fn()} onDone={onDone} />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("2 buổi sắp tới sẽ bị hủy và giải phóng lịch hai bên.")).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByLabelText("Lý do kết thúc lớp (1–500 ký tự)"),
      "Hoàn thành kế hoạch ôn thi sớm.",
    );
    await press("Kết thúc lớp");
    expect(await screen.findByRole("header", { name: "Kết thúc lớp học này?" })).toBeOnTheScreen();
    await press("Xác nhận kết thúc lớp");

    expect(await screen.findByText("Đã kết thúc lớp học.")).toBeOnTheScreen();
    expect(screen.getByText("2 buổi")).toBeOnTheScreen();
    expect(screen.getByText("Đến 20/02/2027")).toBeOnTheScreen();
    expect(screen.getByText("Đã tắt")).toBeOnTheScreen();
    expect(sentIfMatch).toBe('"2"');

    await press("Quay lại chi tiết lớp");
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("INV-23 handles 412 preserving typed reason and retries unknown with same Idempotency-Key", async () => {
    let revision = 1;
    let attempts = 0;
    const keys: (string | null)[] = [];

    server = mockApi({
      "GET /classes/{classId}": () => withEtag(200, makeClass(revision), `"${revision}"`),
      "GET /classes/{classId}/sessions": () => json(200, { items: SESSIONS, nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /operations": () => json(404, { code: "OPERATION_NOT_FOUND" }),
      "POST /classes/{classId}/end": (req) => {
        attempts += 1;
        if (req.headers.get("If-Match") !== '"2"') {
          revision = 2;
          return problem(412, "VERSION_CONFLICT", "Phiên bản lớp đã thay đổi.");
        }
        keys.push(req.headers.get("Idempotency-Key"));
        if (keys.length === 1) {
          return problem(503, "UNAVAILABLE", "Tạm thời gián đoạn.");
        }
        return json(200, {
          classId: CLASS_ID,
          state: "ENDED",
          endedAt: "2026-11-22T03:05:00Z",
          classRevision: 3,
          cancelledFutureSessions: 2,
          readUntil: "2027-02-20T03:05:00Z",
          aiAllowed: false,
        });
      },
    });
    await renderScreen(
      <SelectedStudentProvider>
        <EndClassScreen classId={CLASS_ID} role="PARENT" now={NOW} onBack={jest.fn()} onDone={jest.fn()} />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    await fireEvent.changeText(
      await screen.findByLabelText("Lý do kết thúc lớp (1–500 ký tự)"),
      "Gia đình thay đổi kế hoạch học.",
    );
    await press("Kết thúc lớp");
    await press("Xác nhận kết thúc lớp");

    expect(
      await screen.findByText("Dữ liệu lớp đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Lý do kết thúc lớp (1–500 ký tự)")).toHaveProp(
      "value",
      "Gia đình thay đổi kế hoạch học.",
    );

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Kết thúc lớp" })).toBeEnabled());
    await press("Kết thúc lớp");
    await press("Xác nhận kết thúc lớp");

    expect(await screen.findByText(/Chưa rõ kết quả\. Yêu cầu có thể đã được ghi nhận/)).toBeOnTheScreen();
    await press("Thử lại");
    expect(await screen.findByText("Đã kết thúc lớp học.")).toBeOnTheScreen();
    expect(attempts).toBe(3);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it("shows read-only message if class is already ENDED and 403 lost access", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => withEtag(200, makeClass(3, "ENDED"), '"3"'),
      "GET /classes/{classId}/sessions": () => json(200, { items: [], nextCursor: null }),
    });
    await renderScreen(
      <EndClassScreen classId={CLASS_ID} role="TUTOR" now={NOW} onBack={jest.fn()} onDone={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(
      await screen.findByText("Lớp học này đã kết thúc. Không thể tạo đề nghị đổi lịch, đổi mục tiêu hoặc soạn bài mới."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Kết thúc lớp" })).toBeNull();

    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/sessions": () => problem(403, "FORBIDDEN", "Không có quyền."),
    });
    await renderScreen(
      <EndClassScreen classId={CLASS_ID} role="TUTOR" now={NOW} onBack={jest.fn()} onDone={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });
});
