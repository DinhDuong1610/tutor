import { act, fireEvent, screen } from "@testing-library/react-native";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import { TutorClassListScreen } from "./TutorClassListScreen";

describe("U2b tutor class list", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());
  const renderList = async () => {
    const onOpenClass = jest.fn();
    await renderScreen(
      <TutorClassListScreen onOpenClass={onOpenClass} onCalendar={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );
    return onOpenClass;
  };
  it("reads every page without studentId and opens a class with no next session", async () => {
    server = mockApi({
      "GET /me/classes": (request) => {
        const url = new URL(request.url);
        expect(url.searchParams.has("studentId")).toBe(false);
        return json(
          200,
          url.searchParams.has("cursor")
            ? {
                items: [
                  {
                    class: {
                      id: "class-demo",
                      state: "ACTIVE",
                      durationMinutes: 90,
                      studentDisplayName: "Học sinh giả lập",
                    },
                    nextSession: null,
                  },
                ],
                nextCursor: null,
              }
            : { items: [], nextCursor: "page-two" },
        );
      },
    });
    const open = await renderList();
    expect(
      await screen.findByText("Toán 8 · Học sinh giả lập"),
    ).toBeOnTheScreen();
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Xem lớp" })),
    );
    expect(open).toHaveBeenCalledWith("class-demo");
  });
  it("shows an empty state", async () => {
    server = mockApi({
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderList();
    expect(
      await screen.findByText(
        "Bạn chưa có lớp nào. Lớp sẽ hiện sau khi bạn chấp nhận đề nghị.",
      ),
    ).toBeOnTheScreen();
  });
  it("INV-06 hides classes when access is denied", async () => {
    server = mockApi({
      "GET /me/classes": () =>
        problem(403, "ACCESS_UNAVAILABLE", "Không có quyền"),
    });
    await renderList();
    expect(
      await screen.findByText("Bạn không còn quyền xem nội dung này."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Xem lớp" })).toBeNull();
  });
});
