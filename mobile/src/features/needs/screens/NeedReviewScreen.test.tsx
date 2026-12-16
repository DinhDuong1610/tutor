import { act, fireEvent, screen } from "@testing-library/react-native";
import { emptyWeek, spreadWeek, type WeekPattern } from "@/features/calendar/weekly";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Need } from "../api";
import { NeedReviewScreen } from "./NeedReviewScreen";
import { StyleSheet } from "react-native";

// 10:00 on Thứ 4 18/11/2026 in Vietnam. Fake children only (AGENTS.md).
const NOW = () => new Date("2026-11-18T03:00:00Z");
const TODAY = "2026-11-18";
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const NEED_ID = "3d9e6b5a-4c73-4caf-9c65-8f3b2e4d1a32";
const GOAL = "Củng cố hằng đẳng thức và phân thức đại số trước kỳ thi học kỳ 1.";
const COMPLETE = { goal: GOAL, durationMinutes: 90, frequencyPer7Days: 2, budgetVndSession: 400000, cycleStartDate: "2026-12-02" } as const;

function week(entries: Record<number, [string, string][]>): WeekPattern {
  const result = emptyWeek();
  for (const [day, slots] of Object.entries(entries)) {
    result[Number(day)] = slots.map(([start, end]) => ({ start, end }));
  }
  return result;
}

const evenings: [string, string][] = [["18:00", "21:00"]];
/** The approved frame's free time: Thứ 2, 4, 6 evenings and Thứ 7 morning. */
const FREE = spreadWeek(week({ 0: evenings, 2: evenings, 4: evenings, 5: [["08:00", "11:00"]] }), emptyWeek(), TODAY);

function need(revision: number, status: Need["status"] = "DRAFT", draft: Need["draft"] = COMPLETE): Need {
  return { id: NEED_ID, studentId: MINH.id, revision, versionId: "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43", status, draft, studentCalendarId: null };
}

function withEtag(body: { revision?: number; version?: number }, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: `"${body.revision ?? body.version}"` },
  });
}

const calendar = () => withEtag({ id: "6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", version: 4, timezone: "Asia/Ho_Chi_Minh", windows: FREE } as { version: number });
const students = () => json(200, { items: [MINH], nextCursor: null });
const press = (name: string) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
/** The sheet's "Xác nhận nhu cầu", which sends; the bar's opens the sheet. */
const pressInSheet = (name: string) =>
  act(async () => {
    const buttons = screen.getAllByRole("button", { name });
    fireEvent.press(buttons[buttons.length - 1]);
  });
const confirms = (server: ReturnType<typeof mockApi>) => server.requests.filter((r) => r.method === "POST");

async function renderReview() {
  const handlers = { onBack: jest.fn(), onEdit: jest.fn(), onFindTutors: jest.fn() };
  await renderScreen(<NeedReviewScreen needId={NEED_ID} {...handlers} now={NOW} />, { session: fakeSession("PARENT") });
  return handlers;
}

describe("PH05 Xem lại và xác nhận nhu cầu", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("AC-UC04-01 shows the need as the server holds it, line by line, with the cycle's sessions", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need(2)),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
    });
    await renderReview();

    expect(await screen.findByText("Bản đang lưu · Minh An")).toBeTruthy();
    expect(screen.queryByText(/Đã xác nhận ·/)).toBeNull();
    expect(screen.queryByText("Kiểm tra lại trước khi tìm gia sư. Đây là bản đang lưu trên hệ thống.")).toBeNull();
    expect(screen.getByText("Tổng tối đa chu kỳ 8 buổi")).toBeOnTheScreen();
    expect(screen.getByText("≤ 3.200.000 ₫")).toBeOnTheScreen();
    expect(screen.getByText("Minh An")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Xem lại nhu cầu" })).toBeTruthy();
    for (const text of [
      "Lớp 8",
      "Toán 8, đại số · Học trực tuyến",
      GOAL,
      "Không lọc theo giới tính gia sư · Không yêu cầu lý lịch tư pháp",
      "90 phút",
      "2 buổi/tuần",
      "400.000 ₫",
      "T2 · 18:00–21:00",
      "T4 · 18:00–21:00",
      "T6 · 18:00–21:00",
      "T7 · 08:00–11:00",
      "Không chọn",
      "8 buổi trong 28 ngày, 2 buổi mỗi tuần, từ 02/12 đến 29/12/2026",
      "Vòng nét đứt: số buổi cần mỗi tuần. Giờ cụ thể có khi gửi đề nghị cho gia sư.",
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByLabelText("Tuần 1, 2 buổi")).toBeTruthy();
    expect(screen.getByLabelText("Tuần 4, 2 buổi")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xác nhận & Tìm gia sư" })).toBeEnabled();
    let footer = screen.getByRole("button", { name: "Xác nhận & Tìm gia sư" }).parent;
    while (footer && !StyleSheet.flatten(footer.props.style)?.borderTopWidth) footer = footer.parent;
    expect(footer).toHaveStyle({ marginHorizontal: -16, borderTopLeftRadius: 0, borderTopRightRadius: 0 });
    expect(screen.getByText("Chưa phát sinh chi phí · Chỉ chốt lớp khi hai bên đồng ý.")).toBeOnTheScreen();
  });

  it("M11-fix K4 shows later preferred windows from the actual cycle after subtracting blocked time", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need(2)),
      "GET /students": students,
      "GET /students/{studentId}/calendar": () => withEtag({ version: 4, windows: [
        { kind: "PREFERRED", start: "2026-12-14T11:00:00Z", end: "2026-12-14T14:00:00Z" },
        { kind: "BLOCKED", start: "2026-12-14T12:00:00Z", end: "2026-12-14T13:00:00Z" },
      ] } as { version: number }),
    });
    await renderReview();
    expect(await screen.findByText("T2 · 18:00–19:00")).toBeOnTheScreen();
    expect(screen.getByText("T2 · 20:00–21:00")).toBeOnTheScreen();
    expect(screen.queryByText("Chưa có giờ rảnh")).toBeNull();
    expect(screen.queryByText("T2 · 18:00–21:00")).toBeNull();
  });

  it("asks first, then confirms exactly the version shown (If-Match) and offers to find tutors", async () => {
    let stored = need(2);
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(stored),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
      "POST /needs/{needId}/confirm": () => {
        stored = need(3, "CONFIRMED");
        return withEtag(stored);
      },
    });
    const { onFindTutors } = await renderReview();
    await screen.findByText(GOAL);

    await press("Xác nhận & Tìm gia sư");
    expect(screen.getByRole("header", { name: "Xác nhận nhu cầu này?" })).toBeTruthy();
    expect(
      screen.getByText(
        "Gợi ý gia sư và đề nghị sẽ dùng đúng bản này. Sau khi xác nhận, muốn sửa sẽ tạo bản nháp mới; kết quả cũ được giữ để đối chiếu.",
      ),
    ).toBeTruthy();
    expect(confirms(server)).toHaveLength(0);
    await pressInSheet("Xác nhận nhu cầu");

    const [post] = confirms(server);
    expect(new URL(post.url).pathname).toBe(`/api/v1/needs/${NEED_ID}/confirm`);
    expect(post.headers.get("If-Match")).toBe('"2"');
    expect(post.headers.get("Idempotency-Key")).toBeTruthy();
    expect(await post.json()).toEqual({ confirmed: true });
    expect(await screen.findByText("Đã xác nhận nhu cầu. Bạn có thể tìm gia sư từ bản này.")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Xem lại nhu cầu" })).toBeTruthy();
    expect(screen.getByText("Đã xác nhận · Minh An")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Sửa lại" })).toBeEnabled();

    await press("Xác nhận & Tìm gia sư");
    expect(onFindTutors).toHaveBeenCalledWith(NEED_ID);
  });

  it("'Quay lại' closes the sheet without sending anything", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need(2)),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
    });
    await renderReview();
    await screen.findByText(GOAL);

    await press("Xác nhận & Tìm gia sư");
    // The top bar's back button has the same name; the sheet's comes last.
    await pressInSheet("Quay lại");

    expect(screen.queryByText("Xác nhận nhu cầu này?")).toBeNull();
    expect(confirms(server)).toHaveLength(0);
  });

  it("INV-23 a stale ETag (412) is reloaded and the newer version confirmed against its own ETag", async () => {
    let stored = need(2);
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(stored),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
      "POST /needs/{needId}/confirm": (request) =>
        request.headers.get("If-Match") === '"2"'
          ? problem(412, "PRECONDITION_FAILED", "Dữ liệu đã thay đổi.")
          : withEtag(need(4, "CONFIRMED", stored.draft)),
    });
    await renderReview();
    await screen.findByText(GOAL);
    stored = need(3, "DRAFT", { ...COMPLETE, budgetVndSession: 500000 });

    await press("Xác nhận & Tìm gia sư");
    await pressInSheet("Xác nhận nhu cầu");
    expect(
      await screen.findByText("Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xác nhận & Tìm gia sư" })).toBeDisabled();

    await press("Tải lại");
    // The newer version is what the parent now sees, and confirms.
    expect(await screen.findByText("500.000 ₫")).toBeTruthy();
    await press("Xác nhận & Tìm gia sư");
    await pressInSheet("Xác nhận nhu cầu");

    expect(confirms(server).map((r) => r.headers.get("If-Match"))).toEqual(['"2"', '"3"']);
  });

  it("AC-UC04-01 a version read again while the sheet is open is not what gets confirmed (Đính, #266)", async () => {
    // The sheet hides the review, so the parent never saw the newer budget: confirm what was asked about.
    let stored = need(2);
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(stored),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
      "POST /needs/{needId}/confirm": (request) =>
        request.headers.get("If-Match") === '"3"'
          ? withEtag(need(4, "CONFIRMED", stored.draft))
          : problem(412, "PRECONDITION_FAILED", "Dữ liệu đã thay đổi."),
    });
    const handlers = { onBack: jest.fn(), onEdit: jest.fn(), onFindTutors: jest.fn() };
    const { queryClient } = await renderScreen(<NeedReviewScreen needId={NEED_ID} {...handlers} now={NOW} />, {
      session: fakeSession("PARENT"),
    });
    await screen.findByText("400.000 ₫");

    await press("Xác nhận & Tìm gia sư");
    stored = need(3, "DRAFT", { ...COMPLETE, budgetVndSession: 500000 });
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["needs"] });
    });
    expect(await screen.findByText("500.000 ₫")).toBeTruthy();
    await pressInSheet("Xác nhận nhu cầu");

    expect(confirms(server).map((r) => r.headers.get("If-Match"))).toEqual(['"2"']);
    expect(
      await screen.findByText("Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại."),
    ).toBeTruthy();
    expect(screen.queryByText("Đã xác nhận nhu cầu. Bạn có thể tìm gia sư từ bản này.")).toBeNull();
  });

  it("INV-20 after an unknown outcome the retry resends the same key and precondition", async () => {
    let attempts = 0;
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need(2)),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
      "POST /needs/{needId}/confirm": () => {
        attempts++;
        return attempts === 1 ? problem(503, "SERVICE_UNAVAILABLE", "Hệ thống đang bận.") : withEtag(need(3, "CONFIRMED"));
      },
    });
    const { onFindTutors } = await renderReview();
    await screen.findByText(GOAL);
    await press("Xác nhận & Tìm gia sư");
    await pressInSheet("Xác nhận nhu cầu");

    expect(
      await screen.findByText("Chưa rõ kết quả. Yêu cầu có thể đã được ghi nhận. Thử lại sẽ không tạo bản trùng."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xác nhận & Tìm gia sư" })).toBeDisabled();
    expect(onFindTutors).not.toHaveBeenCalled();
    await press("Thử lại");

    const [first, second] = confirms(server);
    expect(second.headers.get("Idempotency-Key")).toBe(first.headers.get("Idempotency-Key"));
    expect(second.headers.get("If-Match")).toBe(first.headers.get("If-Match"));
    expect(await screen.findByText("Đã xác nhận nhu cầu. Bạn có thể tìm gia sư từ bản này.")).toBeTruthy();
    expect(onFindTutors).toHaveBeenCalledTimes(1);
    expect(onFindTutors).toHaveBeenCalledWith(NEED_ID);
  });

  it("shows the server's reason when it refuses the confirmation (422, free time short)", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need(2)),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
      "POST /needs/{needId}/confirm": () => problem(422, "SCHEDULE_TOO_SHORT", "Giờ rảnh chưa đủ cho tuần 3."),
    });
    await renderReview();
    await screen.findByText(GOAL);
    await press("Xác nhận & Tìm gia sư");
    await pressInSheet("Xác nhận nhu cầu");

    expect(await screen.findByText("Giờ rảnh chưa đủ cho tuần 3.")).toBeTruthy();
  });

  it("an incomplete draft names what is missing and cannot be confirmed; 'Sửa' goes back to PH04", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need(2, "DRAFT", { goal: GOAL, durationMinutes: 90 })),
      "GET /students": students,
      "GET /students/{studentId}/calendar": () => problem(404, "CALENDAR_NOT_FOUND", "Chưa có lịch rảnh."),
    });
    const { onEdit } = await renderReview();

    expect(
      await screen.findByText(
        "Đã lưu nháp. Cần thêm: ngân sách, số buổi mỗi tuần, ngày bắt đầu, giờ rảnh của con. Chưa thể tìm gia sư từ bản nháp.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xác nhận & Tìm gia sư" })).toBeDisabled();
    await press("Sửa lại");
    expect(onEdit).toHaveBeenCalledWith(NEED_ID);
  });

  it("a need already confirmed opens as confirmed, with 'Tìm gia sư' and no edit", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need(3, "CONFIRMED")),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
    });
    await renderReview();

    expect(await screen.findByRole("header", { name: "Xem lại nhu cầu" })).toBeTruthy();
    // The title comes with the need; the actions wait for the child's calendar.
    expect(await screen.findByRole("button", { name: "Xác nhận & Tìm gia sư" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Xác nhận nhu cầu" })).toBeNull();
    expect(screen.queryByText("Đã xác nhận nhu cầu. Bạn có thể tìm gia sư từ bản này.")).toBeNull();
  });

  it("INV-06 another family's need is lost access", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => problem(403, "ACCESS_UNAVAILABLE", "Tài khoản không thể thực hiện thao tác này."),
      "GET /students": students,
    });
    await renderReview();

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
    expect(screen.queryByText("Cho con")).toBeNull();
  });

  it("CR-017 displays location, learning goals, curriculum, teaching styles, and extra filters", async () => {
    const crDraft: Need["draft"] = {
      ...COMPLETE,
      teachingMode: "IN_PERSON",
      wardCode: "20195",
      learningGoals: ["CONSOLIDATE", "GIFTED_EXAM"],
      curriculum: "KET_NOI_TRI_THUC",
      teachingStyles: ["PATIENT_EXPLAINING", "PRACTICE_FOCUSED"],
      tutorGenderRequired: "FEMALE",
      criminalRecordRequired: true,
    };
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need(2, "DRAFT", crDraft)),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
      "GET /admin-divisions": (request) => {
        const codes = new URL(request.url).searchParams.get("codes") ?? "";
        const items = codes.includes("48")
          ? [{ code: "48", name: "Đà Nẵng", level: "PROVINCE", provinceCode: null }]
          : [{ code: "20195", name: "Phường Hải Châu", level: "WARD", provinceCode: "48" }];
        return json(200, { catalogVersion: "2025-07-v1", items, nextCursor: null });
      },
    });
    const { onEdit } = await renderReview();

    expect(await screen.findByText("Toán 8, đại số · Học trực tiếp")).toBeOnTheScreen();
    expect(await screen.findByText("Phường Hải Châu, Đà Nẵng · Chỉ cấp xã/phường, chưa cần số nhà")).toBeOnTheScreen();
    expect(screen.getByText("Mục tiêu: Củng cố bài trên lớp · Ôn thi học sinh giỏi")).toBeOnTheScreen();
    expect(screen.getByText("Bộ sách: Kết nối tri thức với cuộc sống")).toBeOnTheScreen();
    expect(screen.getByText("Cách dạy: Giảng chậm, kỹ · Luyện nhiều bài tập")).toBeOnTheScreen();
    expect(screen.getByText("Chỉ gia sư nữ · Cần lý lịch tư pháp đã xác minh")).toBeOnTheScreen();

    await press("Sửa lại");
    expect(onEdit).toHaveBeenCalledWith(NEED_ID);
  });

  it("CR-017 BOTH mode shows combined title and disables confirm when wardCode is missing", async () => {
    const bothMissingWard: Need["draft"] = {
      ...COMPLETE,
      teachingMode: "BOTH",
      wardCode: null,
    };
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need(2, "DRAFT", bothMissingWard)),
      "GET /students": students,
      "GET /students/{studentId}/calendar": calendar,
    });
    await renderReview();

    expect(await screen.findByText("Toán 8, đại số · Học trực tuyến hoặc trực tiếp")).toBeOnTheScreen();
    expect(
      screen.getByText("Đã lưu nháp. Cần thêm: xã/phường nơi con học. Chưa thể tìm gia sư từ bản nháp."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Xác nhận & Tìm gia sư" })).toBeDisabled();
  });
});
