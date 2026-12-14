import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { clearStore, fakeSession, storeSession, storedSession } from "@/shared/test/session";
import { preloadRoutes } from "@/shared/test/preloadRoutes";

// COM01 on the real route tree: the role areas, the temporary way in from PH01 and the session.
const INBOX = {
  items: [
    {
      id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
      eventType: "CLASS_CREATED",
      targetType: "CLASS",
      targetId: "9f0e8d7c-6b5a-4c3d-8e2f-1a0b9c8d7e6f",
      targetVersion: "1",
      createdAt: "2026-11-17T14:02:00Z",
      read: false,
    },
  ],
  nextCursor: null,
};

// #123: compile the route tree before the first test, with its own timeout.
beforeAll(preloadRoutes, 120_000);

describe("COM01 routes", () => {
  let server: ReturnType<typeof mockApi>;
  beforeEach(() => clearStore());
  afterEach(() => server.restore());

  it("opens the parent's inbox from the Thông báo tab (#205)", async () => {
    server = mockApi({
      "GET /students": () => json(200, { items: [], nextCursor: null }),
      "GET /me/notifications": () => json(200, INBOX),
    });
    storeSession(fakeSession("PARENT"));
    await renderRouter("./src/app", { initialUrl: "/parent" });

    await act(async () => fireEvent.press(await screen.findByRole("tab", { name: /^Thông báo/ })));

    expect(screen).toHavePathname("/parent/notifications");
    expect(await screen.findByText("Lớp học đã được chốt")).toBeOnTheScreen();
    expect(server.unexpected).toEqual([]);
  });

  it("shows the tutor's inbox at the tutor route", async () => {
    server = mockApi({ "GET /me/notifications": () => json(200, { ...INBOX, items: [{ ...INBOX.items[0], eventType: "OFFER_SENT" }] }) });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor/notifications" });

    expect(await screen.findByText("Bạn có đề nghị nhận lớp mới")).toBeOnTheScreen();
  });

  // Fake class of the notification's target, as CL01 reads it.
  const CLASS = {
    id: INBOX.items[0].targetId,
    studentId: "7c2e9a14-3b6d-4f8e-a1c5-2d4b6e8f0a13",
    studentDisplayName: "Minh An",
    tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
    revision: 1,
    state: "ACTIVE",
    priceVndSession: 375000,
    durationMinutes: 90,
    effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
    goal: "Củng cố hằng đẳng thức.",
  };
  const classReads = {
    "GET /classes/{classId}": () => json(200, CLASS),
    "GET /classes/{classId}/sessions": () => json(200, { items: [], nextCursor: null }),
  };

  it("marks the parent's class notification read, opens CL01 with the class, and comes back to the inbox", async () => {
    server = mockApi({
      "GET /me/notifications": () => json(200, INBOX),
      "POST /notifications/{notificationId}/read": () => json(200, { ...INBOX.items[0], read: true }),
      ...classReads,
      "GET /students": () =>
        json(200, { items: [{ id: CLASS.studentId, displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" }], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
    });
    storeSession(fakeSession("PARENT"));
    await renderRouter("./src/app", { initialUrl: "/parent/notifications" });

    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Lớp học đã được chốt, Chưa đọc, 21:02 17/11/2026" })),
    );

    await screen.findByRole("button", { name: "Xem thỏa thuận ›" });
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem thỏa thuận ›" })));
    expect(await screen.findByText(CLASS.goal)).toBeOnTheScreen();
    expect(screen).toHavePathname(`/parent/classes/${CLASS.id}`);
    expect(server.requests.filter((r) => r.method === "POST")).toHaveLength(1);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/notifications");
  });

  it("opens the tutor's class on CL01 from a class notification already read, without marking it", async () => {
    server = mockApi({
      "GET /me/notifications": () => json(200, { ...INBOX, items: [{ ...INBOX.items[0], read: true }] }),
      ...classReads,
    });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor/notifications" });

    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Lớp học đã được chốt, Đã đọc, 21:02 17/11/2026" })),
    );

    await screen.findByRole("button", { name: "Xem thỏa thuận ›" });
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem thỏa thuận ›" })));
    expect(await screen.findByText(CLASS.goal)).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/classes/${CLASS.id}`);
    expect(server.requests.filter((r) => r.method === "POST")).toHaveLength(0);
    expect(server.unexpected).toEqual([]);
  });

  it("opens the parent's offer on PH09 from an offer notification, and comes back to the inbox", async () => {
    const OFFER_ID = "1d2e3f4a-5b6c-4d7e-8f9a-0b1c2d3e4f01";
    const note = { ...INBOX.items[0], eventType: "OFFER_REJECTED", targetType: "OFFER", targetId: OFFER_ID };
    const offer = {
      id: OFFER_ID,
      needId: "3d9e6b5a-4c73-4caf-9c65-8f3b2e4d1a32",
      needVersionId: "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43",
      revision: 2,
      state: "REJECTED",
      tutorId: CLASS.tutorId,
      goalSnapshot: "Toán 8, hằng đẳng thức và phân thức",
      durationMinutes: 90,
      frequencyPer7Days: 2,
      cycleStartDate: "2026-11-18",
      rateVnd60: 250000,
      priceVndSession: 375000,
      schedule: [{ start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" }],
      sentAt: "2026-11-17T11:00:00Z",
      expiresAt: "2026-11-19T11:00:00Z",
      reasonCode: "NOT_AVAILABLE",
      classId: null,
    };
    server = mockApi({
      "GET /me/notifications": () => json(200, { ...INBOX, items: [note] }),
      "POST /notifications/{notificationId}/read": () => json(200, { ...note, read: true }),
      "GET /offers/{offerId}": () =>
        new Response(JSON.stringify(offer), { status: 200, headers: { "Content-Type": "application/json", ETag: '"2"' } }),
      "GET /students": () =>
        json(200, { items: [{ id: CLASS.studentId, displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" }], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
    });
    storeSession(fakeSession("PARENT"));
    await renderRouter("./src/app", { initialUrl: "/parent/notifications" });

    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Gia sư đã trả lời đề nghị của bạn, Chưa đọc, 21:02 17/11/2026" })),
    );

    expect(await screen.findByText(`Mục tiêu: ${offer.goalSnapshot}`)).toBeOnTheScreen();
    expect(screen.getByText("Gia sư đã từ chối")).toBeOnTheScreen();
    expect(screen).toHavePathname(`/parent/offers/${OFFER_ID}`);
    expect(server.requests.filter((r) => r.method === "POST")).toHaveLength(1);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/notifications");
  });

  it("opens the tutor's offer on GS05 from an offer notification, and comes back to the inbox", async () => {
    const OFFER_ID = "2e3f4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a02";
    const note = { ...INBOX.items[0], eventType: "OFFER_SENT", targetType: "OFFER", targetId: OFFER_ID };
    const offer = {
      id: OFFER_ID,
      needId: "3d9e6b5a-4c73-4caf-9c65-8f3b2e4d1a32",
      needVersionId: "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43",
      revision: 1,
      state: "PENDING",
      tutorId: CLASS.tutorId,
      goalSnapshot: "Toán 8, hằng đẳng thức và phân thức",
      durationMinutes: 90,
      frequencyPer7Days: 2,
      cycleStartDate: "2026-11-18",
      rateVnd60: 250000,
      priceVndSession: 375000,
      schedule: [{ start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" }],
      sentAt: "2026-11-17T11:00:00Z",
      expiresAt: "2026-11-19T11:00:00Z",
      reasonCode: null,
      classId: null,
    };
    server = mockApi({
      "GET /me/notifications": () => json(200, { ...INBOX, items: [note] }),
      "POST /notifications/{notificationId}/read": () => json(200, { ...note, read: true }),
      "GET /offers/{offerId}": () =>
        new Response(JSON.stringify(offer), { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } }),
    });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor/notifications" });

    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Bạn có đề nghị nhận lớp mới, Chưa đọc, 21:02 17/11/2026" })),
    );

    expect(await screen.findByText(`“${offer.goalSnapshot}”`)).toBeOnTheScreen();
    expect(screen.getByText("Đang chờ bạn trả lời")).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/offers/${OFFER_ID}`);
    expect(server.requests.filter((r) => r.method === "POST")).toHaveLength(1);
    expect(server.unexpected).toEqual([]);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/tutor/notifications");
  });

  it("ends the session on a 401", async () => {
    server = mockApi({
      "GET /me/notifications": () => problem(401, "AUTHENTICATION_REQUIRED", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."),
    });
    storeSession(fakeSession("PARENT"));
    await renderRouter("./src/app", { initialUrl: "/parent/notifications" });

    expect(await screen.findByRole("header", { name: "Chào mừng trở lại" })).toBeOnTheScreen();
    await waitFor(() => expect(storedSession()).toBeUndefined());
  });

  it("keeps a tutor out of the parent's inbox route", async () => {
    server = mockApi({});
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/parent/notifications" });

    await waitFor(() => expect(screen).toHavePathname("/tutor"));
    // The parent's area never mounts: the only inbox read is the tutor tab bar's badge (#205).
    expect(screen.queryByText("Hộp thông báo")).toBeNull();
    expect(screen.queryByRole("tab", { name: "Tìm gia sư" })).toBeNull();
    expect(server.requests.filter((r) => r.url.includes("/me/notifications")).length).toBeLessThanOrEqual(1);
  });

  it("opens CL03 for a tutor from a SCHEDULE_CHANGE notification (D05, D12)", async () => {
    const REQUEST_ID = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
    const SESSION_ID = "00000000-0000-4000-8000-000000000001";
    const note = {
      ...INBOX.items[0],
      eventType: "SCHEDULE_CHANGE_PENDING",
      targetType: "SCHEDULE_CHANGE",
      targetId: REQUEST_ID,
    };
    const change = {
      id: REQUEST_ID,
      classId: CLASS.id,
      originalSessionId: SESSION_ID,
      kind: "RESCHEDULE",
      revision: 1,
      proposerId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
      proposedDuring: { start: "2030-11-25T11:00:00Z", end: "2030-11-25T12:30:00Z" },
      reason: "Xin đổi sang chiều Thứ 4",
      state: "PENDING",
      expiresAt: "2030-11-20T02:15:00Z",
      resultSessionId: null,
      failureCode: null,
    };
    server = mockApi({
      "GET /me/notifications": () => json(200, { ...INBOX, items: [note] }),
      "POST /notifications/{notificationId}/read": () => json(200, { ...note, read: true }),
      "GET /schedule-change-requests/{requestId}": () =>
        new Response(JSON.stringify(change), { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } }),
      ...classReads,
    });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor/notifications" });

    await act(async () =>
      fireEvent.press(
        await screen.findByRole("button", { name: "Có đề xuất đổi lịch, cần bạn trả lời, Chưa đọc, 21:02 17/11/2026" }),
      ),
    );

    expect(await screen.findByText("Xin đổi sang chiều Thứ 4")).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/classes/${CLASS.id}/schedule-changes/${REQUEST_ID}`);
    expect(server.unexpected).toEqual([]);
  });

  it("opens CL05 for a parent from a LESSON_LOG_PUBLISHED notification (D06, D12)", async () => {
    const LOG_ID = "9c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f";
    const SESSION_ID = "00000000-0000-4000-8000-000000000002";
    const note = {
      ...INBOX.items[0],
      eventType: "LESSON_LOG_PUBLISHED",
      targetType: "LESSON_LOG_VERSION",
      targetId: LOG_ID,
    };
    const log = {
      id: LOG_ID,
      classId: CLASS.id,
      sessionId: SESSION_ID,
      version: 1,
      headRevision: 2,
      status: "PUBLISHED",
      reportedAttendance: "PRESENT",
      actualDuring: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
      taughtContent: "Ôn tập hằng đẳng thức.",
      professionalFeedback: "",
      nextPlan: "",
      publishedAt: "2026-11-18T13:00:00Z",
      attendanceState: "PENDING",
      eligibleForNewAiContext: false,
    };
    server = mockApi({
      "GET /me/notifications": () => json(200, { ...INBOX, items: [note] }),
      "POST /notifications/{notificationId}/read": () => json(200, { ...note, read: true }),
      "GET /lesson-log-versions/{logVersionId}": () => json(200, log),
      ...classReads,
      "GET /classes/{classId}/sessions": () =>
        json(200, {
          items: [
            {
              id: SESSION_ID,
              classId: CLASS.id,
              ordinal: 1,
              revision: 1,
              state: "SCHEDULED",
              resultState: "PENDING_CONFIRM",
              makeupForId: null,
              during: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
            },
          ],
          nextCursor: null,
        }),
      "GET /students": () =>
        json(200, { items: [{ id: CLASS.studentId, displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" }], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () =>
        new Response(JSON.stringify(log), { status: 200, headers: { "Content-Type": "application/json", ETag: '"2"' } }),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: [], nextCursor: null }),
    });
    storeSession(fakeSession("PARENT"));
    await renderRouter("./src/app", { initialUrl: "/parent/notifications" });

    await act(async () =>
      fireEvent.press(
        await screen.findByRole("button", {
          name: "Gia sư đã gửi nhật ký buổi học, cần bạn xác nhận, Chưa đọc, 21:02 17/11/2026",
        }),
      ),
    );

    expect(await screen.findByText("Ôn tập hằng đẳng thức.")).toBeOnTheScreen();
    expect(screen).toHavePathname(`/parent/classes/${CLASS.id}/sessions/${SESSION_ID}/confirm`);
    expect(server.unexpected).toEqual([]);
  });

  it("opens GS07 for a tutor from a MATERIAL_VERSION notification (D03, D12)", async () => {
    const MATERIAL_ID = "1e2f3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b";
    const note = {
      ...INBOX.items[0],
      eventType: "MATERIAL_EXTRACTION_REVIEW",
      targetType: "MATERIAL_VERSION",
      targetId: MATERIAL_ID,
      read: true,
    };
    const material = {
      id: MATERIAL_ID,
      classId: CLASS.id,
      materialId: "3a4b5c6d-7e8f-4a9b-8c0d-1e2f3a4b5c6d",
      version: 1,
      revision: 1,
      accessEpoch: 1,
      title: "Đề cương Toán 8",
      state: "REVIEW",
      capabilities: { viewOriginal: true, downloadOriginal: true, useAi: false, readDerivative: false },
      failureCode: null,
      mediaType: "application/pdf",
      pageCount: 2,
      segmentCount: 1,
      lowTextPages: [],
    };
    server = mockApi({
      "GET /me/notifications": () => json(200, { ...INBOX, items: [note] }),
      "GET /material-versions/{materialVersionId}": () =>
        new Response(JSON.stringify(material), { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } }),
      "GET /material-versions/{materialVersionId}/segments": () => json(200, { items: [], nextCursor: null }),
    });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor/notifications" });

    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Học liệu đã trích xuất, cần kiểm tra đoạn nguồn, Đã đọc, 21:02 17/11/2026" })),
    );

    expect(await screen.findByRole("header", { name: "Đề cương Toán 8" })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/classes/${CLASS.id}/materials/${MATERIAL_ID}`);
    expect(server.unexpected).toEqual([]);
  });

  it("ends the session when resolving a notification target returns 401", async () => {
    const REQUEST_ID = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
    const note = {
      ...INBOX.items[0],
      eventType: "SCHEDULE_CHANGE_PENDING",
      targetType: "SCHEDULE_CHANGE",
      targetId: REQUEST_ID,
      read: true,
    };
    server = mockApi({
      "GET /me/notifications": () => json(200, { ...INBOX, items: [note] }),
      "GET /schedule-change-requests/{requestId}": () =>
        problem(401, "AUTHENTICATION_REQUIRED", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."),
    });
    storeSession(fakeSession("PARENT"));
    await renderRouter("./src/app", { initialUrl: "/parent/notifications" });

    await act(async () =>
      fireEvent.press(
        await screen.findByRole("button", { name: "Có đề xuất đổi lịch, cần bạn trả lời, Đã đọc, 21:02 17/11/2026" }),
      ),
    );

    expect(await screen.findByRole("header", { name: "Chào mừng trở lại" })).toBeOnTheScreen();
    await waitFor(() => expect(storedSession()).toBeUndefined());
  });

  it("opens COM03 support case and COM04 privacy request from parent COM01", async () => {
    const CASE_ID = "11111111-1111-4111-8111-111111111111";
    const PRIVACY_ID = "33333333-3333-4333-8333-333333333333";
    const caseNote = {
      ...INBOX.items[0],
      id: "44444444-4444-4444-8444-444444444441",
      eventType: "SUPPORT_CASE_UPDATED",
      targetType: "SUPPORT_CASE",
      targetId: CASE_ID,
      read: false,
    };
    const privacyNote = {
      ...INBOX.items[0],
      id: "44444444-4444-4444-8444-444444444443",
      eventType: "PRIVACY_REQUEST_UPDATED",
      targetType: "PRIVACY_REQUEST",
      targetId: PRIVACY_ID,
      createdAt: "2026-11-16T14:02:00Z",
      read: true,
    };
    server = mockApi({
      "GET /students": () => json(200, { items: [], nextCursor: null }),
      "GET /me/notifications": () => json(200, { items: [caseNote, privacyNote], nextCursor: null }),
      "POST /notifications/{notificationId}/read": () => json(200, { ...caseNote, read: true }),
      "GET /support/cases/{caseId}": () =>
        new Response(
          JSON.stringify({
            id: CASE_ID,
            reporterId: "00000000-0000-4000-8000-0000000000a1",
            relatedClassId: null,
            assigneeId: null,
            state: "IN_PROGRESS",
            category: "Tranh chấp buổi học",
            description: "Kiểm tra giờ buổi 1.",
            revision: 1,
            createdAt: "2026-11-17T10:00:00Z",
            updatedAt: "2026-11-17T10:00:00Z",
            resolution: null,
          }),
          { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
        ),
      "GET /support/cases/{caseId}/messages": () => json(200, { items: [], nextCursor: null }),
      "GET /support/cases/{caseId}/grant-requests": () => json(200, { items: [], nextCursor: null }),
      "GET /privacy/requests/{requestId}": () =>
        json(200, {
          id: PRIVACY_ID,
          scope: "ACCOUNT",
          subjectId: "00000000-0000-4000-8000-0000000000a1",
          requesterId: "00000000-0000-4000-8000-0000000000a1",
          state: "BLOCKED_PENDING_PURGE",
          requestedAt: "2026-11-16T10:00:00Z",
          blockedAt: "2026-11-16T10:00:00Z",
          activeDueAt: "2026-11-23T10:00:00Z",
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
        }),
    });
    storeSession(fakeSession("PARENT"));
    await renderRouter("./src/app", { initialUrl: "/parent/notifications" });

    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Bạn có thông báo mới, Chưa đọc, 21:02 17/11/2026" })),
    );
    expect(await screen.findByRole("header", { name: "Theo dõi hỗ trợ" })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/parent/support/${CASE_ID}`);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/notifications");

    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Bạn có thông báo mới, Đã đọc, 21:02 16/11/2026" })),
    );
    expect(await screen.findByRole("header", { name: "Theo dõi yêu cầu xóa" })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/parent/privacy/${PRIVACY_ID}`);
    expect(server.unexpected).toEqual([]);
  });

  it("opens COM03 support grant request, support case, and COM04 privacy request from tutor COM01", async () => {
    const CASE_ID = "11111111-1111-4111-8111-111111111111";
    const GRANT_REQ_ID = "22222222-2222-4222-8222-222222222222";
    const MATERIAL_VERSION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const PRIVACY_ID = "33333333-3333-4333-8333-333333333333";
    const grantNote = {
      ...INBOX.items[0],
      id: "44444444-4444-4444-8444-444444444442",
      eventType: "SUPPORT_GRANT_REQUESTED",
      targetType: "SUPPORT_GRANT_REQUEST",
      targetId: GRANT_REQ_ID,
      read: false,
    };
    const caseNote = {
      ...INBOX.items[0],
      id: "44444444-4444-4444-8444-444444444444",
      eventType: "SUPPORT_CASE_UPDATED",
      targetType: "SUPPORT_CASE",
      targetId: CASE_ID,
      createdAt: "2026-11-16T14:02:00Z",
      read: true,
    };
    const privacyNote = {
      ...INBOX.items[0],
      id: "44444444-4444-4444-8444-444444444445",
      eventType: "PRIVACY_REQUEST_UPDATED",
      targetType: "PRIVACY_REQUEST",
      targetId: PRIVACY_ID,
      createdAt: "2026-11-15T14:02:00Z",
      read: true,
    };
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [grantNote, caseNote, privacyNote], nextCursor: null }),
      "POST /notifications/{notificationId}/read": () => json(200, { ...grantNote, read: true }),
      "GET /support/grant-requests/{grantRequestId}": () =>
        new Response(
          JSON.stringify({
            id: GRANT_REQ_ID,
            caseId: CASE_ID,
            materialVersionId: MATERIAL_VERSION_ID,
            requesterId: "00000000-0000-4000-8000-0000000000f1",
            purpose: "Kiểm tra trang 2 học liệu.",
            state: "PENDING",
            requestedUntil: "2030-11-19T10:00:00Z",
            revision: 1,
          }),
          { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
        ),
      "GET /material-versions/{materialVersionId}": () => json(404, {}),
      "GET /support/cases/{caseId}": () =>
        new Response(
          JSON.stringify({
            id: CASE_ID,
            reporterId: "00000000-0000-4000-8000-0000000000a2",
            relatedClassId: null,
            assigneeId: null,
            state: "NEW",
            category: "Học liệu sai nội dung",
            description: "Kiểm tra trang 2.",
            revision: 1,
            createdAt: "2026-11-16T10:00:00Z",
            updatedAt: "2026-11-16T10:00:00Z",
            resolution: null,
          }),
          { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
        ),
      "GET /support/cases/{caseId}/messages": () => json(200, { items: [], nextCursor: null }),
      "GET /support/cases/{caseId}/grant-requests": () => json(200, { items: [], nextCursor: null }),
      "GET /privacy/requests/{requestId}": () =>
        json(200, {
          id: PRIVACY_ID,
          scope: "MATERIAL_VERSION",
          subjectId: MATERIAL_VERSION_ID,
          requesterId: "00000000-0000-4000-8000-0000000000a2",
          state: "BLOCKED_PENDING_PURGE",
          requestedAt: "2026-11-15T10:00:00Z",
          blockedAt: "2026-11-15T10:00:00Z",
          activeDueAt: "2026-11-22T10:00:00Z",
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
        }),
    });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor/notifications" });

    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Bạn có thông báo mới, Chưa đọc, 21:02 17/11/2026" })),
    );
    expect(await screen.findByRole("header", { name: "Yêu cầu quyền tạm học liệu" })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/support/grant-requests/${GRANT_REQ_ID}`);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/tutor/notifications");

    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Bạn có thông báo mới, Đã đọc, 21:02 16/11/2026" })),
    );
    expect(await screen.findByRole("header", { name: "Theo dõi hỗ trợ" })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/support/${CASE_ID}`);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Bạn có thông báo mới, Đã đọc, 21:02 15/11/2026" })),
    );
    expect(await screen.findByRole("header", { name: "Theo dõi yêu cầu xóa" })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/privacy/${PRIVACY_ID}`);
    expect(server.unexpected).toEqual([]);
  });
});
