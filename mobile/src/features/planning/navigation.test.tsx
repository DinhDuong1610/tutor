import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import type { MaterialVersion } from "@/features/materials/labels";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { preloadRoutes } from "@/shared/test/preloadRoutes";
import { clearStore, fakeSession, storeSession } from "@/shared/test/session";
import type { Context, PlanDraft } from "./labels";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const SESSION_ID = "00000000-0000-4000-8000-000000000001";
const VERSION_ID = "8a5c1d94-6e7f-4a01-9c23-4d5e6f708192";
const MATERIAL_ID = "9a5c1d94-6e7f-4a01-9c23-4d5e6f708199";
const SEG_ID = "11111111-1111-4111-8111-111111111111";
const CONTEXT_ID = "55555555-5555-4555-8555-555555555555";
const PLAN_V1_ID = "77777777-7777-4777-8777-777777777777";

const CLASS = {
  id: CLASS_ID,
  studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
  studentDisplayName: "Minh An",
  tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
  revision: 1,
  state: "ACTIVE" as const,
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức.",
};

const FUTURE_SESSION = {
  id: SESSION_ID,
  classId: CLASS_ID,
  ordinal: 1,
  revision: 1,
  state: "SCHEDULED" as const,
  resultState: "UPCOMING" as const,
  makeupForId: null,
  during: { start: "2030-11-20T11:00:00Z", end: "2030-11-20T12:30:00Z" },
};

function withEtag(status: number, body: unknown, etag = '"1"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

beforeAll(preloadRoutes, 120_000);

let server: ReturnType<typeof mockApi>;
beforeEach(() => clearStore());
afterEach(() => server?.restore());

describe("GS08 and GS09 tutor routes", () => {
  it("walks end-to-end: CL02 session -> GS08 -> manual GS09 draft -> edit activity -> edit homework", async () => {
    storeSession(fakeSession("TUTOR"));
    let revision = 1;
    let draft: PlanDraft | null = null;

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [FUTURE_SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/ai-availability": () =>
        json(200, { enabled: false, reasonCode: "FEATURE_DISABLED", classDayRemaining: 0, tutorDayRemaining: 0, policyVersion: "v1" }),
      "GET /classes/{classId}/ai-jobs": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/plan-versions": () =>
        json(200, { items: draft ? [draft] : [], nextCursor: null }),
      "POST /classes/{classId}/preparation-contexts": async (req) => {
        const body = await req.json();
        const ctx: Context = { id: CONTEXT_ID, classId: CLASS_ID, durationMinutes: 90, ...body };
        return withEtag(201, ctx, '"1"');
      },
      "POST /classes/{classId}/sessions/{sessionId}/plan-versions": async (req) => {
        const body = await req.json();
        draft = {
          id: PLAN_V1_ID,
          planId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          classId: CLASS_ID,
          sessionId: SESSION_ID,
          contextId: CONTEXT_ID,
          revision: 1,
          planRevision: 1,
          version: 1,
          state: "DRAFT",
          origin: "MANUAL",
          title: body.title,
          goal: body.goal,
          activities: body.activities,
          homework: body.homework,
          privateDraftAnswer: body.privateDraftAnswer,
          citations: body.citations,
          warnings: [],
        };
        return withEtag(201, draft, '"1"');
      },
      "GET /plan-versions/{planVersionId}": () => withEtag(200, draft, `"${revision}"`),
      "PATCH /plan-versions/{planVersionId}": async (req) => {
        const body = await req.json();
        revision += 1;
        draft = { ...draft!, ...body, revision };
        return withEtag(200, draft, `"${revision}"`);
      },
      "POST /plan-versions/{planVersionId}/approve": () => {
        revision += 1;
        draft = { ...draft!, state: "APPROVED", revision, planRevision: 2 };
        return withEtag(200, draft, `"${revision}"`);
      },
      "POST /classes/{classId}/sessions/{sessionId}/publication": () =>
        withEtag(
          200,
          {
            planId: draft!.planId,
            planVersionId: draft!.id,
            classId: CLASS_ID,
            sessionId: SESSION_ID,
            publicationRevision: 2,
            origin: draft!.origin,
            title: draft!.title,
            goal: draft!.goal,
            activities: draft!.activities,
            homework: draft!.homework,
            citations: [],
            publishedAt: "2026-12-18T13:15:00Z",
          },
          '"2"',
        ),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        withEtag(
          200,
          {
            planId: draft!.planId,
            planVersionId: draft!.id,
            classId: CLASS_ID,
            sessionId: SESSION_ID,
            publicationRevision: 2,
            origin: draft!.origin,
            title: draft!.title,
            goal: draft!.goal,
            activities: draft!.activities,
            homework: draft!.homework,
            citations: [],
            publishedAt: "2026-12-18T13:15:00Z",
          },
          '"2"',
        ),
    });

    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}/sessions` });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: /Buổi 1 trên 1/ })));
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Soạn bài cho buổi" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/plans/new`);

    await fireEvent.changeText(await screen.findByLabelText("Chủ đề buổi học"), "Bình phương một tổng");
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Tôi tự soạn thủ công ›" })));
    await waitFor(() => expect(screen).toHavePathname(`/tutor/plans/${PLAN_V1_ID}/draft`));
    expect(await screen.findByDisplayValue("Bình phương một tổng")).toBeOnTheScreen();

    // Edit activity 1 (adjust to 90 min to match class duration for GS10 review)
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Sửa hoạt động 1 ›" })));
    expect(screen).toHavePathname(`/tutor/plans/${PLAN_V1_ID}/activities/1`);
    await fireEvent.changeText(await screen.findByLabelText("Thời lượng (phút)"), "90");
    await fireEvent.changeText(screen.getByLabelText("Nội dung hoạt động"), "Ôn và chứng minh công thức.");
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Lưu hoạt động" })));
    await waitFor(() => expect(screen).toHavePathname(`/tutor/plans/${PLAN_V1_ID}/draft`));
    expect(await screen.findByText("Ôn và chứng minh công thức.")).toBeOnTheScreen();

    // Edit homework & private answer
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Sửa bài tập & đáp án ›" })));
    expect(screen).toHavePathname(`/tutor/plans/${PLAN_V1_ID}/homework`);
    await fireEvent.changeText(await screen.findByLabelText("Bài tập về nhà cho học sinh"), "Làm bài 5 SGK.");
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Lưu bài tập & đáp án" })));
    await waitFor(() => expect(screen).toHavePathname(`/tutor/plans/${PLAN_V1_ID}/draft`));
    expect(await screen.findByText("Làm bài 5 SGK.")).toBeOnTheScreen();

    // GS09 -> GS10 review -> approve & publish -> CL06 tutor published lesson
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem lại để duyệt ›" })));
    await waitFor(() => expect(screen).toHavePathname(`/tutor/plans/${PLAN_V1_ID}/review`));
    expect(await screen.findByText("Đạt 4/4")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Duyệt và công bố ›" })));
    expect(await screen.findByText("Đã công bố cho buổi 1.")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem bài soạn đã công bố ›" })));
    await waitFor(() =>
      expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/sessions/${SESSION_ID}/lesson`),
    );
    expect(await screen.findByText("Bình phương một tổng")).toBeOnTheScreen();
    expect(screen.getByText("Làm bài 5 SGK.")).toBeOnTheScreen();
    expect(server.requests.map((r) => new URL(r.url).pathname)).not.toContain("/api/v1/students");
  });

  it("navigates from GS07 revocation -> affected draft in GS09 -> source segment viewer -> remove citation", async () => {
    storeSession(fakeSession("TUTOR"));
    let matState: MaterialVersion["state"] = "READY";
    let matRevision = 3;
    let draftRevision = 2;
    let draft: PlanDraft = {
      id: PLAN_V1_ID,
      planId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      classId: CLASS_ID,
      sessionId: SESSION_ID,
      contextId: null,
      revision: draftRevision,
      planRevision: 2,
      version: 1,
      state: "DRAFT",
      origin: "AI",
      title: "Hằng đẳng thức",
      goal: "Nắm chắc 3 hằng đẳng thức.",
      activities: [{ ordinal: 1, kind: "REVIEW", content: "Ôn tập.", minutes: 90 }],
      homework: "",
      privateDraftAnswer: "",
      citations: [
        {
          materialVersionId: VERSION_ID,
          segmentId: SEG_ID,
          materialTitle: "Đề cương chương 1",
          locator: "Trang 1 · Đoạn 1",
          excerpt: "(a + b)^2 = a^2 + 2ab + b^2",
        },
      ],
      warnings: ["Học liệu trích dẫn đã bị thu hồi."],
    };

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /material-versions/{materialVersionId}": () =>
        withEtag(
          200,
          {
            id: VERSION_ID,
            classId: CLASS_ID,
            materialId: MATERIAL_ID,
            version: 1,
            revision: matRevision,
            accessEpoch: 1,
            title: "Đề cương chương 1",
            state: matState,
            capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
            failureCode: null,
            mediaType: "application/pdf",
            pageCount: 5,
            segmentCount: 3,
            lowTextPages: [],
          },
          `"${matRevision}"`,
        ),
      "GET /material-versions/{materialVersionId}/grants": () => json(200, { items: [], nextCursor: null }),
      "POST /material-versions/{materialVersionId}/revoke": () => {
        matState = "REVOKED";
        matRevision = 4;
        return withEtag(
          200,
          {
            materialVersionId: VERSION_ID,
            newAccessEpoch: 2,
            derivativesBlocked: true,
            affectedPlanVersionIds: [PLAN_V1_ID],
          },
          '"4"',
        );
      },
      "GET /plan-versions/{planVersionId}": () => withEtag(200, draft, `"${draftRevision}"`),
      "GET /source-segments/{segmentId}": () => problem(404, "SOURCE_REVOKED", "Đã thu hồi."),
      "PATCH /plan-versions/{planVersionId}": async (req) => {
        const body = await req.json();
        draftRevision += 1;
        draft = { ...draft, ...body, revision: draftRevision, warnings: [] };
        return withEtag(200, draft, `"${draftRevision}"`);
      },
    });

    await renderRouter("./src/app", {
      initialUrl: `/tutor/classes/${CLASS_ID}/materials/${VERSION_ID}`,
    });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Thu hồi phiên bản" })));
    const sheet = screen.getByRole("header", { name: "Thu hồi phiên bản này?" }).parent!;
    await act(async () => fireEvent.press(within(sheet).getByRole("button", { name: "Thu hồi phiên bản" })));

    expect(await screen.findByText("Bài soạn bị ảnh hưởng")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Mở bài soạn bị ảnh hưởng 1" })));

    await waitFor(() => expect(screen).toHavePathname(`/tutor/plans/${PLAN_V1_ID}/draft`));
    expect(await screen.findByText("Học liệu trích dẫn đã bị thu hồi.")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem đoạn nguồn Trang 1 · Đoạn 1 ›" })));
    await waitFor(() => expect(screen).toHavePathname(`/tutor/plans/${PLAN_V1_ID}/sources/${SEG_ID}`));
    expect(await screen.findByText("Không còn đọc được đoạn nguồn")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại bài soạn" })));
    await waitFor(() => expect(screen).toHavePathname(`/tutor/plans/${PLAN_V1_ID}/draft`));

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Bỏ nguồn 1" })));
    expect(await screen.findByText("Chưa có trích dẫn nguồn học liệu nào trong bản nháp này.")).toBeOnTheScreen();
  });

  it("opens CL06 published lesson from parent CL02 and navigates back to class list on child switch", async () => {
    storeSession(fakeSession("PARENT"));
    const MINH = { id: CLASS.studentId, displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
    const NGOC = { id: "7c2e9a14-3b6d-4f8e-a1c5-2d4b6e8f0a13", displayName: "Bảo Ngọc", grade: 8, revision: 1, shortGoal: "" };

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [FUTURE_SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH, NGOC], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/materials": () =>
        json(200, {
          items: [
            {
              id: VERSION_ID,
              classId: CLASS_ID,
              materialId: MATERIAL_ID,
              version: 1,
              revision: 1,
              accessEpoch: 1,
              title: "Đề cương chương 1",
              state: "READY",
              capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
              failureCode: null,
              mediaType: "application/pdf",
              pageCount: 5,
              segmentCount: 3,
              lowTextPages: [],
            },
          ],
          nextCursor: null,
        }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        json(200, {
          planId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          planVersionId: PLAN_V1_ID,
          classId: CLASS_ID,
          sessionId: SESSION_ID,
          publicationRevision: 1,
          origin: "AI",
          title: "Hằng đẳng thức đáng nhớ",
          goal: "Phân tích đa thức dùng 3 hằng đẳng thức.",
          activities: [{ ordinal: 1, kind: "PRACTICE", content: "Làm bài tập nhóm 1.", minutes: 90 }],
          homework: "Làm bài 1, 2 SGK.",
          privateDraftAnswer: "Đáp án riêng không hiển thị cho phụ huynh.",
          citations: [
            {
              materialVersionId: VERSION_ID,
              locator: "Trang 1 · Đoạn 1",
            },
          ],
          publishedAt: "2026-12-18T13:15:00Z",
        }),
    });

    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}/sessions` });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: /Buổi 1 trên 1/ })));
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Bài soạn buổi học" })));
    await waitFor(() =>
      expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/sessions/${SESSION_ID}/lesson`),
    );

    expect(await screen.findByText("Hằng đẳng thức đáng nhớ")).toBeOnTheScreen();
    expect(await screen.findByText("Làm bài tập nhóm 1.")).toBeOnTheScreen();
    expect(screen.getByText("Làm bài 1, 2 SGK.")).toBeOnTheScreen();
    expect(screen.queryByText(/Đáp án riêng/)).toBeNull();

    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" })),
    );
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 8." })));
    await waitFor(() => expect(screen).toHavePathname("/parent/classes"));
  });
});
