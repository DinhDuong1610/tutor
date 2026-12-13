import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Session } from "../weeks";
import { SessionChangeScreen } from "./SessionChangeScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const TUTOR_ID = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const SESSION_ID = "00000000-0000-4000-8000-000000000001";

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
  ordinal: 2,
  revision: 4,
  resultState: "UPCOMING",
  makeupForId: null,
  state: "SCHEDULED",
  during: { start: "2026-11-25T11:00:00Z", end: "2026-11-25T12:30:00Z" },
};

const NOW = () => new Date("2026-11-22T03:00:00Z");
const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));

describe("CL03 Hủy buổi tương lai (CancelSessionScreen)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("AC-UC08-02 AT13 cancels a future session via ConfirmSheet, retries unknown with same Idempotency-Key", async () => {
    const keys: (string | null)[] = [];
    let attempts = 0;
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /operations": () => json(404, { code: "OPERATION_NOT_FOUND" }),
      "POST /sessions/{sessionId}/cancel": async (req) => {
        attempts += 1;
        keys.push(req.headers.get("Idempotency-Key"));
        expect(req.headers.get("If-Match")).toBe('"4"');
        expect(await req.json()).toEqual({ reason: "Học sinh ốm đột xuất." });
        if (attempts === 1) {
          return problem(503, "UNAVAILABLE", "Tạm thời gián đoạn.");
        }
        return json(200, {
          id: SESSION_ID,
          classId: CLASS_ID,
          revision: 5,
          scheduleState: "CANCELLED",
          resultState: "CANCELLED",
          during: SESSION.during,
          makeupForId: null,
        });
      },
    });
    const onCancelled = jest.fn();
    await renderScreen(
      <SessionChangeScreen
        classId={CLASS_ID}
        sessionId={SESSION_ID}
        role="TUTOR"
        now={NOW}
        onBack={jest.fn()}
        onProposed={jest.fn()}
        onCancelled={onCancelled}
      />,
      { session: fakeSession("TUTOR") },
    );

    await act(async () => fireEvent.press(await screen.findByRole("tab", { name: "Hủy buổi" })));
    await fireEvent.changeText(screen.getByLabelText("Lý do hủy buổi (1–500 ký tự)"), "Học sinh ốm đột xuất.");
    await press("Hủy buổi học này");

    expect(await screen.findByText(/Buổi 2 \(Thứ 4, 25\/11\/2026, 18:00–19:30\) sẽ bị hủy/)).toBeOnTheScreen();
    await press("Hủy buổi học");

    expect(await screen.findByText(/Chưa rõ kết quả\. Yêu cầu có thể đã được ghi nhận/)).toBeOnTheScreen();
    expect(onCancelled).not.toHaveBeenCalled();

    await press("Thử lại");
    await waitFor(() => expect(onCancelled).toHaveBeenCalledTimes(1));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it("requires a reason before opening ConfirmSheet", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
    });
    await renderScreen(
      <SessionChangeScreen
        classId={CLASS_ID}
        sessionId={SESSION_ID}
        role="TUTOR"
        now={NOW}
        onBack={jest.fn()}
        onProposed={jest.fn()}
        onCancelled={jest.fn()}
      />,
      { session: fakeSession("TUTOR") },
    );

    await act(async () => fireEvent.press(await screen.findByRole("tab", { name: "Hủy buổi" })));
    await press("Hủy buổi học này");
    expect(await screen.findByText("Lỗi: Nhập lý do hủy buổi.")).toBeOnTheScreen();
    expect(screen.queryByRole("header", { name: "Hủy buổi học này?" })).toBeNull();
  });
});
