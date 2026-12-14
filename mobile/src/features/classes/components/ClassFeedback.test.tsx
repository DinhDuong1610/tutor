import { act, screen, waitFor } from "@testing-library/react-native";
import { mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import { ClassFeedback } from "./ClassFeedback";

const SESSION_ID = "00000000-0000-4000-8000-000000000001";
const FEEDBACK = "Dữ liệu kiểm thử: cần luyện thêm phép biến đổi phân thức.";
const response = (status = "PUBLISHED") => new Response(JSON.stringify({
  id: "00000000-0000-4000-8000-000000000002", sessionId: SESSION_ID,
  status, professionalFeedback: FEEDBACK, publishedAt: "2026-12-14T12:30:00Z",
}), { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } });

describe("U2c published class feedback", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it.each(["PARENT", "TUTOR"] as const)("shows the published feedback for %s and drops it on access loss", async (role) => {
    let allowed = true;
    server = mockApi({ "GET /sessions/{sessionId}/lesson-log": () => allowed ? response() : problem(403, "FORBIDDEN", "Không có quyền.") });
    const { queryClient } = await renderScreen(<ClassFeedback sessionId={SESSION_ID} ordinal={3} />, { session: fakeSession(role) });
    expect(await screen.findByText(FEEDBACK)).toBeOnTheScreen();
    expect(screen.getByText("14/12/2026 · Buổi 3")).toBeOnTheScreen();
    allowed = false;
    await act(async () => queryClient.invalidateQueries({ queryKey: ["lesson-logs", SESSION_ID, "current"] }));
    await waitFor(() => expect(screen.queryByText(FEEDBACK)).toBeNull());
    expect(server.unexpected).toEqual([]);
  });

  it("never places an unpublished draft on the class summary", async () => {
    server = mockApi({ "GET /sessions/{sessionId}/lesson-log": () => response("DRAFT") });
    await renderScreen(<ClassFeedback sessionId={SESSION_ID} ordinal={3} />, { session: fakeSession("TUTOR") });
    await screen.findByText("Xem nhật ký từng buổi để đọc nhận xét gia sư đã công bố.");
    expect(screen.queryByText(FEEDBACK)).toBeNull();
  });
});
