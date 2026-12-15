import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { TutorProfile } from "../api";
import { TutorProfileScreen } from "./TutorProfileScreen";

const DESCRIPTION =
  "Tôi dạy Toán lớp 8 theo phương pháp gợi mở, giúp học sinh nắm chắc căn bản rồi mới luyện dạng nâng cao vừa sức.";

const BASE_PROFILE: TutorProfile = {
  id: "4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a",
  version: 2,
  status: "APPROVED",
  description: DESCRIPTION,
  experienceMonths: 24,
  rateVnd60: 250000,
  revision: 3,
  teachingMode: "BOTH",
  baseWardCode: "20195",
  teachingArea: { kind: "RADIUS", radiusKm: 10 },
  travelBufferMinutes: 30,
  onlineTools: ["DRAWING_TABLET", "CAMERA"],
  learningGoalsTaught: ["FOUNDATION", "CONSOLIDATE"],
  curricula: ["KET_NOI_TRI_THUC"],
  teachingStyles: ["PATIENT_EXPLAINING"],
  occupation: "SCHOOL_TEACHER",
  genderSelfDeclared: "FEMALE",
  availableUntil: "2026-12-31",
  maxActiveClasses: 5,
};

const CATALOG = [
  { code: "01", name: "Thành phố Hà Nội", level: "PROVINCE", provinceCode: null, parentCode: null },
  { code: "20195", name: "Phường An Đông", level: "WARD", provinceCode: "01", parentCode: "01" },
  { code: "20198", name: "Phường Hòa Khánh", level: "WARD", provinceCode: "01", parentCode: "01" },
];

const divisionRoutes = {
  "GET /admin-divisions": (request: Request) => {
    const url = new URL(request.url);
    const codes = (url.searchParams.get("codes") ?? "").split(",").filter(Boolean);
    const level = url.searchParams.get("level");
    const provinceCode = url.searchParams.get("provinceCode");
    let items = CATALOG;
    if (codes.length > 0) items = items.filter((d) => codes.includes(d.code));
    if (level) items = items.filter((d) => d.level === level);
    if (provinceCode) items = items.filter((d) => d.provinceCode === provinceCode);
    return json(200, { items, nextCursor: null });
  },
};

const withEtag = (body: unknown, revision = 3) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json", ETag: `"${revision}"` },
  });

const press = (name: string) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const type = (label: string, text: string) =>
  act(async () => fireEvent.changeText(screen.getByLabelText(label), text));

describe("CR-017 GS02 tutor profile criteria & location", () => {
  it("renders summary with resolved division names, criteria labels, gender, availableUntil, and maxActiveClasses", async () => {
    mockApi({
      ...divisionRoutes,
      "GET /me/tutor-profile": () => withEtag(BASE_PROFILE),
      "GET /me/tutor-profile/verification": () => problem(404, "TUTOR_VERIFICATION_NOT_FOUND", "Chưa gửi."),
    });

    await renderScreen(<TutorProfileScreen onBack={jest.fn()} onNext={jest.fn()} />, {
      session: fakeSession("TUTOR"),
    });

    expect(await screen.findByText("Phường An Đông, Thành phố Hà Nội")).toBeOnTheScreen();
    expect(screen.getByText("Cả hai")).toBeOnTheScreen();
    expect(screen.getByText("Trong bán kính 10 km")).toBeOnTheScreen();
    expect(screen.getByText("30 phút giữa 2 lớp trực tiếp")).toBeOnTheScreen();
    expect(screen.getByText("Bảng vẽ điện tử, Camera")).toBeOnTheScreen();
    expect(screen.getByText("Lấy lại gốc · Củng cố bài trên lớp")).toBeOnTheScreen();
    expect(screen.getByText("Kết nối tri thức với cuộc sống")).toBeOnTheScreen();
    expect(screen.getByText("Giảng chậm, kỹ")).toBeOnTheScreen();
    expect(screen.getByText("Giáo viên đang dạy")).toBeOnTheScreen();
    expect(screen.getByText("Nữ")).toBeOnTheScreen();
    expect(screen.getByText("31/12/2026")).toBeOnTheScreen();
    expect(screen.getByText("5 lớp")).toBeOnTheScreen();
    expect(screen.queryByText(/FOUNDATION|SCHOOL_TEACHER|FEMALE/)).toBeNull();
    assertMobileA11y();
  });

  it("validates required baseWardCode / travelBufferMinutes / dates and saves CR-017 fields then clears them on switch to ONLINE", async () => {
    let current = {
      ...BASE_PROFILE,
      status: "DRAFT" as const,
      teachingMode: "ONLINE" as const,
      baseWardCode: null,
      teachingArea: null,
      travelBufferMinutes: null,
    };
    const api = mockApi({
      ...divisionRoutes,
      "GET /me/tutor-profile": () => withEtag(current, current.revision),
      "GET /me/tutor-profile/verification": () => problem(404, "TUTOR_VERIFICATION_NOT_FOUND", "Chưa gửi."),
      "PUT /me/tutor-profile": async (request) => {
        const body = (await request.json()) as Partial<TutorProfile>;
        current = { ...current, ...body, revision: current.revision + 1 } as typeof current;
        return withEtag(current, current.revision);
      },
    });

    await renderScreen(<TutorProfileScreen onBack={jest.fn()} onNext={jest.fn()} />, {
      session: fakeSession("TUTOR"),
    });
    const editBtn = await screen.findByRole("button", { name: "Sửa ›" });
    await act(async () => fireEvent.press(editBtn));

    // Switch ONLINE -> IN_PERSON without selecting baseWardCode -> fails validation locally
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Học trực tiếp" })));
    await type("Thời gian đệm di chuyển (phút)", "150");
    await type("Nhận dạy đến ngày (dd/mm/yyyy, không bắt buộc)", "31/02/2027");
    await type("Số lớp tối đa muốn nhận cùng lúc (1–20, không bắt buộc)", "25");
    await press("Lưu nháp");

    expect(await screen.findByText(/Chọn xã\/phường làm điểm gốc/)).toBeOnTheScreen();
    expect(screen.getByText(/Thời gian đệm di chuyển cần từ 0 đến 120 phút/)).toBeOnTheScreen();
    expect(screen.getByText(/Ngày không hợp lệ/)).toBeOnTheScreen();
    expect(screen.getByText(/Số lớp tối đa cần từ 1 đến 20/)).toBeOnTheScreen();
    expect(api.requests.filter((r) => r.method === "PUT")).toHaveLength(0);

    // Fix fields & pick base ward via DivisionPicker
    await type("Thời gian đệm di chuyển (phút)", "25");
    await type("Nhận dạy đến ngày (dd/mm/yyyy, không bắt buộc)", "15/06/2027");
    await type("Số lớp tối đa muốn nhận cùng lúc (1–20, không bắt buộc)", "3");
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: /Xã\/phường làm điểm gốc/ })),
    );
    await act(async () => fireEvent.press(await screen.findByText("Thành phố Hà Nội")));
    await act(async () => fireEvent.press(await screen.findByText("Phường Hòa Khánh")));
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Không khai" })));
    await press("Lưu nháp");

    expect(await screen.findByText("Đã lưu nháp hồ sơ.")).toBeOnTheScreen();
    const put1 = api.requests.filter((r) => r.method === "PUT")[0];
    expect(await put1.json()).toMatchObject({
      teachingMode: "IN_PERSON",
      baseWardCode: "20198",
      teachingArea: { kind: "RADIUS", radiusKm: 10 },
      travelBufferMinutes: 25,
      availableUntil: "2027-06-15",
      maxActiveClasses: 3,
      genderSelfDeclared: null,
    });
    assertMobileA11y();

    // Switching back to ONLINE clears IN_PERSON fields with null
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Học trực tuyến" })));
    await press("Lưu nháp");
    await waitFor(() => expect(api.requests.filter((r) => r.method === "PUT")).toHaveLength(2));
    const put2 = api.requests.filter((r) => r.method === "PUT")[1];
    const put2Json = (await put2.json()) as Record<string, unknown>;
    expect(put2Json).toMatchObject({
      teachingMode: "ONLINE",
      baseWardCode: null,
      teachingArea: null,
    });
    expect(put2Json.travelBufferMinutes).toBeUndefined();
  });
});
