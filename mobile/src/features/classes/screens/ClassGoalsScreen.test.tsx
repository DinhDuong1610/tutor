import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { SelectedStudentProvider } from "@/features/students/selection";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { ClassGoalVersion } from "../labels";
import { ClassGoalsScreen } from "./ClassGoalsScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const TUTOR_ID = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const PARENT_ID = "00000000-0000-4000-8000-0000000000a1";
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };

const EFFECTIVE_GOAL = "Củng cố hằng đẳng thức và phân thức đại số cơ bản.";
const PROPOSED_GOAL = "Mở rộng ôn tập bất đẳng thức và giải bài toán bằng cách lập phương trình.";

const V1: ClassGoalVersion = {
  id: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  classId: CLASS_ID,
  version: 1,
  proposedBy: PARENT_ID,
  parentApprovedAt: "2026-11-10T03:00:00Z",
  tutorApprovedAt: "2026-11-10T03:00:00Z",
  goal: EFFECTIVE_GOAL,
  status: "EFFECTIVE",
};

const V2_PROPOSED: ClassGoalVersion = {
  id: "5f108d72-6e95-4ecb-9e87-a14d406f3255",
  classId: CLASS_ID,
  version: 2,
  proposedBy: TUTOR_ID,
  parentApprovedAt: null,
  tutorApprovedAt: "2026-11-22T03:00:00Z",
  goal: PROPOSED_GOAL,
  status: "PROPOSED",
};

const withEtag = (status: number, body: unknown, etag = '"1"') =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ETag: etag } });
const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));

describe("CL01 Mục tiêu lớp học (ClassGoalsScreen)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("UC04 D05 proposes a new goal keeping effective goal until both sides approve", async () => {
    let classRevision = 1;
    let goals: ClassGoalVersion[] = [V1];
    server = mockApi({
      "GET /classes/{classId}": () =>
        withEtag(
          200,
          {
            id: CLASS_ID,
            studentId: MINH.id,
            studentDisplayName: "Minh An",
            tutorId: TUTOR_ID,
            revision: classRevision,
            state: "ACTIVE",
            priceVndSession: 375000,
            durationMinutes: 90,
            effectiveGoalVersionId: V1.id,
            goal: EFFECTIVE_GOAL,
          },
          `"${classRevision}"`,
        ),
      "GET /classes/{classId}/sessions": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/goal-versions": () => json(200, { items: goals, nextCursor: null }),
      "POST /classes/{classId}/goal-versions": async (req) => {
        expect(req.headers.get("If-Match")).toBe('"1"');
        const body = (await req.json()) as { goal: string };
        classRevision = 2;
        const next: ClassGoalVersion = {
          id: V2_PROPOSED.id,
          classId: CLASS_ID,
          version: 2,
          proposedBy: TUTOR_ID,
          parentApprovedAt: null,
          tutorApprovedAt: "2026-11-22T03:05:00Z",
          goal: body.goal,
          status: "PROPOSED",
        };
        goals = [next, V1];
        return withEtag(201, next, '"2"');
      },
    });

    await renderScreen(<ClassGoalsScreen classId={CLASS_ID} role="TUTOR" onBack={jest.fn()} />, {
      session: fakeSession("TUTOR", { accountId: TUTOR_ID }),
    });

    expect(await screen.findByText("Mục tiêu đang hiệu lực")).toBeOnTheScreen();
    expect(screen.getAllByText(EFFECTIVE_GOAL)).toHaveLength(2);
    expect(screen.getByText("Đang hiệu lực")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Mục tiêu mới (20–2.000 ký tự)"), PROPOSED_GOAL);
    await press("Gửi đề xuất mục tiêu");

    expect(
      await screen.findByText("Đã gửi đề xuất mục tiêu mới. Mục tiêu cũ vẫn giữ hiệu lực cho tới khi bên còn lại đồng ý."),
    ).toBeOnTheScreen();
    expect(await screen.findByText("Đang chờ đồng ý")).toBeOnTheScreen();
    expect(
      screen.getByText("Đã ghi nhận đồng ý của bạn. Đang chờ bên còn lại xác nhận; mục tiêu hiệu lực hiện tại chưa đổi."),
    ).toBeOnTheScreen();
  });

  it("AC-UC04-03 AC-UC04-04 parent approves pending goal proposal -> becomes EFFECTIVE while keeping history", async () => {
    let classRevision = 2;
    let currentGoal = EFFECTIVE_GOAL;
    let goals: ClassGoalVersion[] = [V2_PROPOSED, V1];

    server = mockApi({
      "GET /classes/{classId}": () =>
        withEtag(
          200,
          {
            id: CLASS_ID,
            studentId: MINH.id,
            studentDisplayName: "Minh An",
            tutorId: TUTOR_ID,
            revision: classRevision,
            state: "ACTIVE",
            priceVndSession: 375000,
            durationMinutes: 90,
            effectiveGoalVersionId: goals[0].status === "EFFECTIVE" ? V2_PROPOSED.id : V1.id,
            goal: currentGoal,
          },
          `"${classRevision}"`,
        ),
      "GET /classes/{classId}/sessions": () => json(200, { items: [], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /classes/{classId}/goal-versions": () => json(200, { items: goals, nextCursor: null }),
      "POST /classes/{classId}/goal-versions/{goalVersionId}/decision": async (req) => {
        expect(req.headers.get("If-Match")).toBe('"2"');
        expect(await req.json()).toEqual({ decision: "APPROVE" });
        classRevision = 3;
        currentGoal = PROPOSED_GOAL;
        const approved: ClassGoalVersion = {
          ...V2_PROPOSED,
          parentApprovedAt: "2026-11-22T04:00:00Z",
          status: "EFFECTIVE",
        };
        goals = [approved, { ...V1, status: "SUPERSEDED" }];
        return withEtag(200, approved, '"3"');
      },
    });

    await renderScreen(
      <SelectedStudentProvider>
        <ClassGoalsScreen classId={CLASS_ID} role="PARENT" onBack={jest.fn()} />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT", { accountId: PARENT_ID }) },
    );

    expect(await screen.findByText("Đang chờ đồng ý")).toBeOnTheScreen();
    await press("Chấp thuận mục tiêu");
    expect(await screen.findByRole("header", { name: "Chấp thuận mục tiêu mới?" })).toBeOnTheScreen();
    await press("Xác nhận chấp thuận");

    expect(
      await screen.findByText("Đã chấp thuận mục tiêu mới. Mục tiêu mới đã có hiệu lực cho các lần soạn bài tiếp theo."),
    ).toBeOnTheScreen();
    expect(await screen.findByText("Bản trước đây")).toBeOnTheScreen();
    expect(screen.getAllByText(PROPOSED_GOAL)).toHaveLength(2);
    expect(screen.getByText(EFFECTIVE_GOAL)).toBeOnTheScreen();
  });

  it("handles 412 preserving goal draft, empty goals list, and 403 lost access", async () => {
    let classRevision = 1;
    server = mockApi({
      "GET /classes/{classId}": () =>
        withEtag(
          200,
          {
            id: CLASS_ID,
            studentId: MINH.id,
            studentDisplayName: "Minh An",
            tutorId: TUTOR_ID,
            revision: classRevision,
            state: "ACTIVE",
            priceVndSession: 375000,
            durationMinutes: 90,
            effectiveGoalVersionId: V1.id,
            goal: EFFECTIVE_GOAL,
          },
          `"${classRevision}"`,
        ),
      "GET /classes/{classId}/sessions": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/goal-versions": () => json(200, { items: [], nextCursor: null }),
      "POST /classes/{classId}/goal-versions": (req) => {
        if (req.headers.get("If-Match") !== '"2"') {
          classRevision = 2;
          return problem(412, "VERSION_CONFLICT", "Dữ liệu lớp đã thay đổi.");
        }
        return withEtag(201, V2_PROPOSED, '"3"');
      },
    });
    await renderScreen(<ClassGoalsScreen classId={CLASS_ID} role="TUTOR" onBack={jest.fn()} />, {
      session: fakeSession("TUTOR", { accountId: TUTOR_ID }),
    });

    expect(await screen.findByText("Chưa có lịch sử phiên bản mục tiêu nào.")).toBeOnTheScreen();
    assertMobileA11y();
    await fireEvent.changeText(screen.getByLabelText("Mục tiêu mới (20–2.000 ký tự)"), PROPOSED_GOAL);
    await press("Gửi đề xuất mục tiêu");

    expect(
      await screen.findByText("Dữ liệu lớp đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Mục tiêu mới (20–2.000 ký tự)")).toHaveProp("value", PROPOSED_GOAL);

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Gửi đề xuất mục tiêu" })).toBeEnabled());

    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/sessions": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/goal-versions": () => problem(403, "FORBIDDEN", "Không có quyền."),
    });
    await renderScreen(<ClassGoalsScreen classId={CLASS_ID} role="TUTOR" onBack={jest.fn()} />, {
      session: fakeSession("TUTOR", { accountId: TUTOR_ID }),
    });
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });
});
