import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import type { PrivacyRequest } from "@/features/privacy/labels";
import { json, mockApi } from "@/shared/test/mockApi";
import { preloadRoutes } from "@/shared/test/preloadRoutes";
import { clearStore, fakeSession, storeSession } from "@/shared/test/session";
import type { Progress } from "../progress/labels";
import type { SupportCase, SupportGrantRequest } from "./labels";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const STUDENT_ID = "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10";
const TUTOR_ID = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const CASE_ID = "11111111-1111-4111-8111-111111111111";
const GRANT_REQUEST_ID = "99999999-9999-4999-8999-999999999999";
const MATERIAL_VERSION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REQUEST_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PARENT_ACCOUNT = "00000000-0000-4000-8000-0000000000a1";

const SUPPORT_CASE: SupportCase = {
  id: CASE_ID,
  reporterId: PARENT_ACCOUNT,
  relatedClassId: CLASS_ID,
  assigneeId: null,
  state: "NEW",
  category: "Học liệu sai nội dung",
  description: "Nội dung trang 2 có lỗi ký hiệu.",
  revision: 1,
  createdAt: "2026-11-18T10:00:00Z",
  updatedAt: "2026-11-18T10:00:00Z",
  resolution: null,
};

const GRANT_REQUEST: SupportGrantRequest = {
  id: GRANT_REQUEST_ID,
  caseId: CASE_ID,
  materialVersionId: MATERIAL_VERSION_ID,
  requesterId: "00000000-0000-4000-8000-0000000000f1",
  purpose: "Kiểm tra trang 2 học liệu.",
  state: "PENDING",
  requestedUntil: "2030-11-19T10:00:00Z",
  revision: 1,
};

const PRIVACY_REQUEST: PrivacyRequest = {
  id: REQUEST_ID,
  scope: "ACCOUNT",
  subjectId: PARENT_ACCOUNT,
  requesterId: PARENT_ACCOUNT,
  state: "BLOCKED_PENDING_PURGE",
  requestedAt: "2026-11-18T10:00:00Z",
  blockedAt: "2026-11-18T10:00:00Z",
  activeDueAt: "2026-11-25T10:00:00Z",
  backupExpiryAt: null,
  revision: 1,
  stores: [
    { store: "DB_CONTENT", state: "RUNNING", lastErrorCode: null },
    { store: "OBJECTS_AND_VERSIONS", state: "PENDING", lastErrorCode: null },
    { store: "SEGMENTS", state: "PENDING", lastErrorCode: null },
    { store: "RETRIEVAL_INDEX", state: "PENDING", lastErrorCode: null },
    { store: "CACHE", state: "PENDING", lastErrorCode: null },
    { store: "DERIVATIVES", state: "PENDING", lastErrorCode: null },
  ],
  holds: [],
};

const PROGRESS: Progress = {
  studentId: STUDENT_ID,
  classId: CLASS_ID,
  from: "2026-10-21T17:00:00Z",
  to: "2026-11-18T17:00:00Z",
  asOf: "2026-11-18T10:00:00Z",
  definitionVersion: "R0-v1",
  dataRevision: "rev-1",
  arrivedSessionCounts: {
    completed: 1,
    absent: 0,
    cancelled: 0,
    awaitingTutor: 0,
    awaitingParent: 0,
    disputed: 0,
  },
  notYetDueSessions: 1,
  updateRatio: { numerator: 1, denominator: 1, value: 1, status: "AVAILABLE" },
  assignmentCount: 0,
  submissionAttemptCount: 0,
  reviewedAttemptCount: 0,
  sourceSessionIds: [],
  dataCompleteness: "COMPLETE",
  notice: "Dữ kiện xác nhận; không suy ra học lực hoặc mức tiến bộ.",
};

beforeAll(preloadRoutes, 120_000);

let server: ReturnType<typeof mockApi>;
beforeEach(() => clearStore());
afterEach(() => server.restore());

function withEtag(status: number, body: unknown, etag = '"1"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

function baseApi() {
  return mockApi({
    "GET /support/cases": () => json(200, { items: [SUPPORT_CASE], nextCursor: null }),
    "GET /support/grant-requests": () => json(200, { items: [], nextCursor: null }),
    "GET /support/cases/{caseId}": () => withEtag(200, SUPPORT_CASE, '"1"'),
    "GET /support/cases/{caseId}/messages": () => json(200, { items: [], nextCursor: null }),
    "GET /support/cases/{caseId}/grant-requests": () => json(200, { items: [], nextCursor: null }),
    "GET /support/grant-requests/{grantRequestId}": () => withEtag(200, GRANT_REQUEST, '"1"'),
    "GET /material-versions/{materialVersionId}": () => json(404, {}),
    "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    "GET /students": () =>
      json(200, {
        items: [{ id: STUDENT_ID, displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" }],
        nextCursor: null,
      }),
    "GET /privacy/requests": () => json(200, { items: [PRIVACY_REQUEST], nextCursor: null }),
    "GET /privacy/requests/{requestId}": () => json(200, PRIVACY_REQUEST),
    "GET /classes/{classId}": () =>
      json(200, {
        id: CLASS_ID,
        studentId: STUDENT_ID,
        studentDisplayName: "Minh An",
        tutorId: TUTOR_ID,
        revision: 1,
        state: "ACTIVE",
        priceVndSession: 375000,
        durationMinutes: 90,
        effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
        goal: "Củng cố Toán 8.",
      }),
    "GET /classes/{classId}/sessions": () => json(200, { items: [], nextCursor: null }),
    "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
    "GET /students/{studentId}/classes/{classId}/progress": () => json(200, PROGRESS),
  });
}

describe("S6b routes (COM02, COM03, COM04, PH10)", () => {
  it.each([
    ["PARENT", "/parent/support", "Yêu cầu hỗ trợ"],
    ["PARENT", "/parent/support/new", "Tạo yêu cầu hỗ trợ"],
    ["PARENT", `/parent/support/${CASE_ID}`, `Vụ việc #${CASE_ID.slice(0, 8)}`],
    ["PARENT", `/parent/support/grant-requests/${GRANT_REQUEST_ID}`, "Yêu cầu quyền tạm học liệu"],
    ["TUTOR", "/tutor/support", "Yêu cầu hỗ trợ"],
    ["TUTOR", "/tutor/support/new", "Tạo yêu cầu hỗ trợ"],
    ["TUTOR", `/tutor/support/${CASE_ID}`, `Vụ việc #${CASE_ID.slice(0, 8)}`],
    ["TUTOR", `/tutor/support/grant-requests/${GRANT_REQUEST_ID}`, "Yêu cầu quyền tạm học liệu"],
    ["PARENT", "/parent/privacy", "Quyền dữ liệu và yêu cầu xóa"],
    ["PARENT", `/parent/privacy/${REQUEST_ID}`, `Yêu cầu xóa #${REQUEST_ID.slice(0, 8)}`],
    ["TUTOR", "/tutor/privacy", "Quyền dữ liệu và yêu cầu xóa"],
    ["TUTOR", `/tutor/privacy/${REQUEST_ID}`, `Yêu cầu xóa #${REQUEST_ID.slice(0, 8)}`],
    ["PARENT", `/parent/classes/${CLASS_ID}/progress`, "Tiến trình học"],
  ] as const)("renders %s route %s", async (role, url, heading) => {
    storeSession(fakeSession(role, { accountId: PARENT_ACCOUNT }));
    server = baseApi();
    await renderRouter("./src/app", { initialUrl: url });

    expect(await screen.findByRole("header", { name: heading })).toBeOnTheScreen();
    expect(screen).toHavePathname(url.split("?")[0]);
  });

  it("navigates from COM02 to COM03 new and from COM04 to detail", async () => {
    storeSession(fakeSession("PARENT", { accountId: PARENT_ACCOUNT }));
    server = baseApi();
    await renderRouter("./src/app", { initialUrl: "/parent/support" });

    expect(await screen.findByText("Nội dung trang 2 có lỗi ký hiệu.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Tạo yêu cầu hỗ trợ ›" }));
    expect(await screen.findByRole("header", { name: "Tạo yêu cầu hỗ trợ" })).toBeOnTheScreen();
    expect(screen).toHavePathname("/parent/support/new");
  });

  it("navigates from COM04 privacy list to request detail", async () => {
    storeSession(fakeSession("PARENT", { accountId: PARENT_ACCOUNT }));
    server = baseApi();
    await renderRouter("./src/app", { initialUrl: "/parent/privacy" });

    expect(await screen.findByText(`Mã #${REQUEST_ID.slice(0, 8)}`)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Theo dõi chi tiết ›" }));
    expect(
      await screen.findByRole("header", { name: `Yêu cầu xóa #${REQUEST_ID.slice(0, 8)}` }),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname(`/parent/privacy/${REQUEST_ID}`);
  });
});
