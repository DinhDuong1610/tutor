import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { Need } from "@/features/needs/api";
import { SelectedStudentProvider } from "@/features/students/selection";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Candidate, MatchingRun } from "../api";
import { MatchesScreen } from "./MatchesScreen";

// Fake children, tutors and texts only (AGENTS.md).
const NOW = new Date("2026-11-28T03:00:00Z");
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const LAN = { id: "1c8d5a4f-3b62-4b9f-8b54-7e2a1d3c0f21", displayName: "Lan Chi", grade: 8, revision: 1, shortGoal: "" };
const NEED_ID = "3d9e6b5a-4c73-4caf-9c65-8f3b2e4d1a32";
const VERSION = "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43";
const NEW_VERSION = "5f1a8d7c-6e95-4ecb-9e87-0b5d4a6f3c54";
const RUN_ID = "6a2b9e8d-7fa6-4fdc-8f98-1c6e5b7a4d65";
const GOAL = "Toán 8: hằng đẳng thức và phân thức";
const DRAFT = {
  goal: GOAL,
  teachingMode: "ONLINE",
  durationMinutes: 90,
  frequencyPer7Days: 2,
  budgetVndSession: 400000,
  cycleStartDate: "2026-11-30",
} as const;

function need(status: Need["status"] = "CONFIRMED", versionId = VERSION, revision = 2, draft: Need["draft"] = DRAFT): Need {
  return { id: NEED_ID, studentId: MINH.id, revision, versionId, status, draft, studentCalendarId: null };
}

/** The need edited and confirmed again after the search: 120 minutes and a higher budget. */
const LONGER = { ...DRAFT, durationMinutes: 120, budgetVndSession: 500000 } as const;

function withEtag(body: Need) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json", ETag: `"${body.revision}"` },
  });
}

function embeddingPendingResponse(retryAfter = "10") {
  return new Response(
    JSON.stringify({
      type: "urn:tutorbridge:problem:EMBEDDING_PENDING",
      title: "Đang xử lý dữ liệu gợi ý AI.",
      status: 409,
      code: "EMBEDDING_PENDING",
      detail: "Need embedding pending",
      traceId: "0123456789abcdef0123456789abcdef",
    }),
    {
      status: 409,
      headers: { "Content-Type": "application/problem+json", "Retry-After": retryAfter },
    },
  );
}

/** Thứ 2 and Thứ 4, 18:00–19:30 in Vietnam, for four weeks from 30/11/2026. */
const SCHEDULE = [0, 7, 14, 21].flatMap((offset) =>
  [30, 32].map((day) => ({
    start: new Date(Date.UTC(2026, 10, day + offset, 11, 0)).toISOString(),
    end: new Date(Date.UTC(2026, 10, day + offset, 12, 30)).toISOString(),
  })),
);

function candidate(rank: number, name: string, reasons: string[], extra: Partial<Candidate> = {}): Candidate {
  return {
    tutor: {
      tutorId: `7b3c0f9e-8ab7-40ed-9a09-2d7f6c8b5e${String(rank).padStart(2, "0")}`,
      profileVersionId: "8c4d1a0f-9bc8-41fe-8b1a-3e8a7d9c6f76",
      displayName: name,
      description: "Dạy đại số lớp 8 theo từng bước, có bài tập về nhà mỗi buổi học.",
      rateVnd60: 250000,
      experienceMonths: 24,
      experienceLabel: "SELF_DECLARED",
      verificationScopes: ["MATH8_ALGEBRA"],
      verifiedKinds: ["DEGREE"],
    },
    rank,
    priceVndSession: 375000,
    commonSchedule: SCHEDULE,
    reasons,
    tutorCalendarVersionId: "9d5e2b1a-0cd9-42af-9c2b-4f9b8e0d7a87",
    scores: { s: 0.91, e: 0.4, a: 1, m: 0.75, v: 0.5, d: null, total: 0.76 },
    ...extra,
  };
}

const REASONS = [
  "Có dạy mục tiêu củng cố bài trên lớp",
  "Bằng sư phạm Toán",
  "Kinh nghiệm 24 tháng (tự khai).",
  "Khớp 2/2 khung giờ ưu tiên.",
];

function run(candidates: Candidate[], extra: Partial<MatchingRun> = {}): MatchingRun {
  return {
    id: RUN_ID,
    needVersionId: VERSION,
    mode: "S",
    status: "COMPLETED",
    expiresAt: "2026-11-28T05:00:00Z",
    candidates,
    failureCode: null,
    studentCalendarVersionId: "0e6f3c2b-1dea-43b0-8d3c-5a0c9f1e8b98",
    ...extra,
  };
}

const students = () => json(200, { items: [MINH, LAN], nextCursor: null });
const press = (name: string) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const runs = (server: ReturnType<typeof mockApi>) =>
  server.requests.filter((r) => r.method === "POST" && r.url.includes("/matching-runs"));

async function renderMatches(now: () => Date = () => NOW, startOnOpen = false) {
  const handlers = { onBack: jest.fn(), onEdit: jest.fn(), onOpenTutor: jest.fn(), onOtherChild: jest.fn(), onManageStudents: jest.fn() };
  const rendered = await renderScreen(
    <SelectedStudentProvider>
      <MatchesScreen needId={NEED_ID} {...handlers} now={now} startOnOpen={startOnOpen} />
    </SelectedStudentProvider>,
    { session: fakeSession("PARENT") },
  );
  return { ...handlers, queryClient: rendered.queryClient };
}

describe("PH06 Kết quả và so sánh gia sư", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("U2f shows each distinct proposed time as a chip without inventing a continuous availability window", async () => {
    const result = candidate(1, "Gia sư thử nghiệm", REASONS);
    result.commonSchedule = result.commonSchedule.map((window, index) =>
      index === 1 ? { start: "2026-12-02T12:30:00Z", end: "2026-12-02T14:00:00Z" } : window,
    );
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => json(202, run([result])),
    });
    await renderMatches(() => NOW, true);
    await screen.findByText("Gia sư thử nghiệm");
    for (const time of ["18:00–19:30", "19:30–21:00"]) {
      expect(screen.getByText(time).parent?.props.accessibilityLabel).toBe(time);
      expect(screen.getByText(time).props.numberOfLines).toBe(1);
    }
    expect(screen.queryByText("18:00–21:00")).toBeNull();
    expect(screen.getByText("Khớp đủ 8 buổi")).toBeOnTheScreen();
  });

  it("CR-017 defaults to AI mode S on open, never displays % or numeric scores, and does not re-post on filter change", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => json(202, run([candidate(1, "Gia sư thử nghiệm", REASONS)])),
    });
    await renderMatches(() => NOW, true);
    expect(await screen.findByText("Gia sư thử nghiệm")).toBeOnTheScreen();
    expect(runs(server)).toHaveLength(1);
    expect(await runs(server)[0].json()).toEqual({ mode: "S", needVersionId: VERSION });

    expect(screen.getByText("Gợi ý bằng AI theo nhu cầu đã xác nhận")).toBeOnTheScreen();
    expect(screen.getByText("GỢI Ý CHO MINH AN")).toBeOnTheScreen();
    expect(screen.getByText("1 gia sư")).toBeOnTheScreen();
    expect(screen.getByText("Vì sao gợi ý")).toBeOnTheScreen();
    expect(screen.queryByText(/%|0,76|91/)).toBeNull();
    // Distance must NOT show on ONLINE needs
    expect(screen.queryByText(/ước lượng/)).toBeNull();

    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Giá thấp → cao" })));
    expect(runs(server)).toHaveLength(1);
    assertMobileA11y();
  });

  it("CR-017 shows pinnedPrevious, sibling tag, distance only for IN_PERSON/BOTH, and hides a tutor after 204", async () => {
    const inPersonNeed = need("CONFIRMED", VERSION, 2, {
      ...DRAFT,
      teachingMode: "IN_PERSON",
      wardCode: "20195",
    });
    const pinned = candidate(6, "Lê Hoàng Nam", ["Đã dạy Minh An · lớp trước"], {
      pinnedPrevious: true,
      history: "THIS_STUDENT",
      distanceKm: 3.0,
    });
    const ha = candidate(1, "Nguyễn Thu Hà", ["Có dạy mục tiêu củng cố bài trên lớp", "Bằng sư phạm Toán"], {
      distanceKm: 2.4,
      history: "NONE",
    });
    const khang = candidate(2, "Trần Minh Khang", ["Cách dạy: giảng chậm, kỹ"], {
      distanceKm: 5.1,
      history: "SIBLING",
    });

    server = mockApi({
      "GET /needs/{needId}": () => withEtag(inPersonNeed),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => json(202, run([pinned, ha, khang])),
      "POST /needs/{needId}/hidden-tutors": async (request) => {
        expect(await request.json()).toEqual({ tutorId: ha.tutor.tutorId });
        return new Response(null, { status: 204 });
      },
    });
    const { onOpenTutor } = await renderMatches(() => NOW, true);

    expect(await screen.findByText("HỌC TIẾP VỚI GIA SƯ CŨ")).toBeOnTheScreen();
    expect(screen.getByText("Không xếp hạng")).toBeOnTheScreen();
    expect(screen.getByText("Lê Hoàng Nam")).toBeOnTheScreen();
    expect(screen.getByText("Đã dạy Minh An · lớp trước")).toBeOnTheScreen();
    expect(screen.getByText("⌖ khoảng 3,0 km (ước lượng)")).toBeOnTheScreen();

    expect(screen.getByText("2 gia sư")).toBeOnTheScreen();
    expect(screen.getByText("⌖ khoảng 2,4 km (ước lượng)")).toBeOnTheScreen();
    expect(screen.getByText("Đã dạy con khác")).toBeOnTheScreen();
    expect(screen.getByText("đã xác minh")).toBeOnTheScreen();
    expect(screen.getAllByText("tự khai").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/%/)).toBeNull();

    // Hide Nguyễn Thu Hà -> card disappears only after 204
    await press("Ẩn gia sư Nguyễn Thu Hà");
    await waitFor(() => expect(screen.queryByText("Nguyễn Thu Hà")).toBeNull());
    expect(screen.getByText("1 gia sư")).toBeOnTheScreen();
    expect(server.requests.find((r) => r.url.includes("hidden-tutors"))?.headers.get("Idempotency-Key")).toBeTruthy();

    await press("Xem chi tiết Trần Minh Khang");
    expect(onOpenTutor).toHaveBeenCalledWith(khang.tutor.tutorId, RUN_ID);
  });

  it("CR-017 handles 409 EMBEDDING_PENDING waiting state and retries with the same Idempotency-Key", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    try {
      let attempts = 0;
      server = mockApi({
        "GET /needs/{needId}": () => withEtag(need()),
        "GET /students": students,
        "POST /needs/{needId}/matching-runs": () => {
          attempts += 1;
          return attempts === 1
            ? embeddingPendingResponse("10")
            : json(202, run([candidate(1, "Nguyễn Thu Hà", REASONS)]));
        },
      });
      await renderMatches(() => NOW, true);

      expect(await screen.findByText("Đang chuẩn bị gợi ý")).toBeOnTheScreen();
      expect(
        screen.getByText("Hệ thống đang đọc nhu cầu của con để gợi ý gia sư. Màn này tự thử lại, bạn không cần làm gì."),
      ).toBeOnTheScreen();
      expect(screen.getByText("Thử lại sau 10 giây")).toBeOnTheScreen();

      await act(async () => {
        jest.advanceTimersByTime(10_000);
      });

      expect(await screen.findByText("Nguyễn Thu Hà")).toBeOnTheScreen();
      const postRuns = runs(server);
      expect(postRuns).toHaveLength(2);
      expect(postRuns[1].headers.get("Idempotency-Key")).toBe(postRuns[0].headers.get("Idempotency-Key"));
    } finally {
      jest.useRealTimers();
    }
  });

  it("CR-017 offers explicit B fallback when EMBEDDING_PENDING exceeds 2 minutes, never auto-falling back (INV-38)", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    try {
      server = mockApi({
        "GET /needs/{needId}": () => withEtag(need()),
        "GET /students": students,
        "POST /needs/{needId}/matching-runs": async (request) => {
          const body = await request.json();
          if (body.mode === "S") {
            return embeddingPendingResponse("65");
          }
          return json(202, run([candidate(1, "Lê Minh", REASONS)], { mode: "B", algorithmVersion: "B-v2" }));
        },
      });
      await renderMatches(() => NOW, true);

      expect(await screen.findByText("Đang chuẩn bị gợi ý")).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(65_000);
      });
      await act(async () => {
        jest.advanceTimersByTime(65_000);
      });

      expect(await screen.findByText("Chưa gợi ý bằng AI được")).toBeOnTheScreen();
      expect(
        screen.getByText("Bạn có thể xem danh sách xếp theo kinh nghiệm và lịch khớp. Danh sách này không dùng AI."),
      ).toBeOnTheScreen();
      // Never auto-called mode B
      expect(runs(server).every((r) => r.method === "POST")).toBe(true);

      await press("Xem danh sách không dùng AI ›");
      expect(await screen.findByText("Không dùng AI · Xếp theo kinh nghiệm và lịch khớp")).toBeOnTheScreen();
      expect(screen.getByText("Lê Minh")).toBeOnTheScreen();
      expect(screen.queryByText("DANH SÁCH KHÔNG DÙNG AI (KHI PHỤ HUYNH CHỌN)")).toBeNull();
      const last = runs(server)[runs(server).length - 1];
      expect(await last.json()).toEqual({ mode: "B", needVersionId: VERSION, fallbackExplicitlyChosen: true });
    } finally {
      jest.useRealTimers();
    }
  });

  it("CR-017 shows AI unavailable card on FAILED mode S run and only switches to B when parent taps", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": async (request) => {
        const body = await request.json();
        if (body.mode === "S") {
          return json(202, run([], { mode: "S", status: "FAILED", failureCode: "AI_RANKING_UNAVAILABLE" }));
        }
        return json(202, run([candidate(1, "Nguyễn Thị Lan", REASONS)], { mode: "B" }));
      },
    });
    await renderMatches(() => NOW, true);

    expect(await screen.findByText("Chưa gợi ý bằng AI được")).toBeOnTheScreen();
    expect(runs(server)).toHaveLength(1);

    await press("Xem danh sách không dùng AI ›");
    expect(await screen.findByText("Nguyễn Thị Lan")).toBeOnTheScreen();
    expect(screen.getByText("Không dùng AI · Xếp theo kinh nghiệm và lịch khớp")).toBeOnTheScreen();
  });

  it("runs S when the parent chooses AI search, shows first 3 reasons and expands the rest", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () =>
        json(202, run([candidate(1, "Nguyễn Thị Lan", REASONS), candidate(2, "Trần Văn Minh", REASONS.slice(0, 2))])),
    });
    const { onOpenTutor } = await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    expect(runs(server)).toHaveLength(0);

    await press("Tìm gia sư bằng AI");

    const [post] = runs(server);
    expect(new URL(post.url).pathname).toBe(`/api/v1/needs/${NEED_ID}/matching-runs`);
    expect(post.headers.get("If-Match")).toBe('"2"');
    expect(post.headers.get("Idempotency-Key")).toBeTruthy();
    expect(await post.json()).toEqual({ mode: "S", needVersionId: VERSION });

    expect(await screen.findByText("Nguyễn Thị Lan")).toBeTruthy();
    expect(screen.getByText("Trần Văn Minh")).toBeTruthy();
    expect(screen.getByText(`• ${REASONS[2]}`)).toBeTruthy();
    expect(screen.queryByText(`• ${REASONS[3]}`)).toBeNull();
    await press("Xem thêm lý do gợi ý Nguyễn Thị Lan");
    expect(screen.getByText(`• ${REASONS[3]}`)).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();

    await press("Xem chi tiết Nguyễn Thị Lan");
    expect(onOpenTutor).toHaveBeenCalledWith(candidate(1, "", []).tutor.tutorId, RUN_ID);
  });

  it("no tutor fits: the four checked conditions from the need, and a way to change it", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => json(202, run([])),
    });
    const { onEdit, onBack } = await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    await press("Tìm gia sư bằng AI");

    expect(await screen.findByText("Chưa có gia sư đáp ứng đủ điều kiện.")).toBeTruthy();
    for (const text of [
      "Đã kiểm các điều kiện sau với mọi gia sư đang nhận lớp:",
      "• Phạm vi Toán 8, đại số, học trực tuyến",
      "• Giá một buổi 90 phút không vượt 400.000 ₫",
      "• Rảnh đủ 2 buổi mỗi tuần trong cả 28 ngày, trùng giờ rảnh của con",
      "• Hồ sơ đã được xác minh",
      "Bạn có thể nới ngân sách, thêm giờ rảnh hoặc giảm số buổi. Sửa sẽ tạo bản nhu cầu mới.",
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    await press("Sửa nhu cầu");
    expect(onEdit).toHaveBeenCalledWith(NEED_ID);
    await press("Tìm lại sau");
    expect(onBack).toHaveBeenCalled();
  });

  it.each([
    ["a failed B run", () => json(202, run([], { mode: "B", status: "FAILED", failureCode: "AI_RANKING_UNAVAILABLE" }))],
    ["a refusal", () => problem(404, "NEED_NOT_FOUND", "Không tìm thấy nhu cầu học.")],
  ])("%s: one sentence that keeps the need, and a new search on 'Thử lại' (#71, Đính)", async (_case, answer) => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": answer,
    });
    await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    await press("Xem danh sách không dùng AI ›");

    expect(await screen.findByText("Không tìm được lúc này. Nhu cầu của bạn vẫn được giữ.")).toBeTruthy();
    await press("Thử lại");
    const [first, second] = runs(server);
    expect(second).toBeTruthy();
    expect(second.headers.get("Idempotency-Key")).not.toBe(first.headers.get("Idempotency-Key"));
  });

  it("an unknown outcome retries with the same key, so the server answers the first run", async () => {
    let calls = 0;
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () =>
        ++calls === 1
          ? problem(503, "UNAVAILABLE", "Dịch vụ tạm gián đoạn.")
          : json(202, run([candidate(1, "Nguyễn Thị Lan", REASONS)])),
    });
    await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    await press("Tìm gia sư bằng AI");

    expect(await screen.findByRole("button", { name: "Thử lại" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tìm gia sư bằng AI" })).toBeDisabled();
    await press("Thử lại");

    expect(await screen.findByText("Nguyễn Thị Lan")).toBeTruthy();
    const [first, second] = runs(server);
    expect(second.headers.get("Idempotency-Key")).toBe(first.headers.get("Idempotency-Key"));
  });

  it("a need changed since it loaded (412) is reloaded, never searched as it was (INV-23)", async () => {
    let stored = need();
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(stored),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => problem(412, "VERSION_CONFLICT", "Dữ liệu đã thay đổi."),
    });
    await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    await press("Tìm gia sư bằng AI");

    expect(
      await screen.findByText("Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tìm gia sư bằng AI" })).toBeDisabled();

    stored = need("CONFIRMED", NEW_VERSION, 4);
    await press("Tải lại");
    await waitFor(() => expect(screen.queryByText(/Dữ liệu đã thay đổi/)).toBeNull());
    await press("Tìm gia sư bằng AI");
    const second = runs(server)[1];
    expect(second.headers.get("If-Match")).toBe('"4"');
    expect(await second.json()).toMatchObject({ needVersionId: NEW_VERSION });
  });

  it("a result past expiresAt turns stale on time and searches again", async () => {
    let clock = NOW;
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () =>
        json(202, run([candidate(1, "Nguyễn Thị Lan", REASONS)], { expiresAt: "2026-11-28T03:00:01Z" })),
    });
    jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    try {
      await renderMatches(() => clock);
      await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
      await press("Tìm gia sư bằng AI");
      expect(await screen.findByText("Nguyễn Thị Lan")).toBeTruthy();
      expect(screen.queryByText(/Kết quả này đã cũ/)).toBeNull();

      clock = new Date("2026-11-28T03:00:02Z");
      await act(async () => {
        jest.advanceTimersByTime(1500);
      });
      expect(screen.getByText("Kết quả này đã cũ. Tìm lại để có danh sách theo giá và lịch hiện tại.")).toBeTruthy();
      expect(screen.getByText("Nguyễn Thị Lan")).toBeTruthy();
      await press("Tìm lại");
      expect(runs(server)).toHaveLength(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it("CR-017 uses structured reasonItems sources (VERIFIED, SELF_DECLARED, SYSTEM) when provided", async () => {
    const withReasonItems = candidate(
      1,
      "Phạm Minh Đức",
      ["Lý do cũ không dùng"],
      {
        reasonItems: [
          { text: "Chứng chỉ chuyên môn hợp lệ.", source: "VERIFIED" },
          { text: "Kinh nghiệm 18 tháng.", source: "SELF_DECLARED" },
          { text: "Giá 375.000 ₫ một buổi 90 phút.", source: "SYSTEM" },
          { text: "Dạy sát sách giáo khoa Kết nối tri thức.", source: "SELF_DECLARED" },
        ],
      },
    );
    withReasonItems.tutor.verifiedKinds = ["DEGREE", "EXPERIENCE"];
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => json(202, run([withReasonItems])),
    });
    await renderMatches(() => NOW, true);

    expect(await screen.findByText("Phạm Minh Đức")).toBeOnTheScreen();
    expect(screen.getByText("• Chứng chỉ chuyên môn hợp lệ.")).toBeOnTheScreen();
    expect(screen.getByText("• Kinh nghiệm 18 tháng.")).toBeOnTheScreen();
    expect(screen.getByText("• Giá 375.000 ₫ một buổi 90 phút.")).toBeOnTheScreen();
    expect(screen.queryByText("• Dạy sát sách giáo khoa Kết nối tri thức.")).toBeNull();
    expect(screen.queryByText("• Lý do cũ không dùng")).toBeNull();
    expect(screen.getAllByText("đã xác minh")).toHaveLength(1);
    expect(screen.getAllByText("tự khai")).toHaveLength(1);

    await press("Xem thêm lý do gợi ý Phạm Minh Đức");
    expect(screen.getByText("• Dạy sát sách giáo khoa Kết nối tri thức.")).toBeOnTheScreen();
    expect(screen.getAllByText("tự khai")).toHaveLength(2);
    assertMobileA11y();
  });

  it("results of a version the need has moved past are kept for reference, with a search from the current one", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need("CONFIRMED", NEW_VERSION, 4)),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => json(202, run([candidate(1, "Nguyễn Thị Lan", REASONS)])),
    });
    await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    await press("Tìm gia sư bằng AI");

    expect(
      await screen.findByText(
        "Đây là kết quả của bản nhu cầu cũ, chỉ để đối chiếu. Tìm lại từ bản đang hiệu lực để gửi đề nghị.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Nguyễn Thị Lan")).toBeTruthy();
    await press("Tìm từ bản mới");
    const second = runs(server)[1];
    expect(second.headers.get("If-Match")).toBe('"4"');
    expect(await second.json()).toMatchObject({ needVersionId: NEW_VERSION });
  });

  it("results kept after the need moves on show the price with the duration they were searched for (Codex, #274)", async () => {
    let stored = need();
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(stored),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => json(202, run([candidate(1, "Nguyễn Thị Lan", REASONS)])),
    });
    const { queryClient } = await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    await press("Tìm gia sư bằng AI");
    await screen.findByText("Nguyễn Thị Lan");

    stored = need("CONFIRMED", NEW_VERSION, 4, LONGER);
    await act(async () => {
      await queryClient.refetchQueries();
    });

    expect(
      await screen.findByText("Đây là kết quả của bản nhu cầu cũ, chỉ để đối chiếu. Tìm lại từ bản đang hiệu lực để gửi đề nghị."),
    ).toBeTruthy();
    expect(screen.getByText("375.000 ₫")).toBeTruthy();
    expect(screen.getByText("/ buổi 90p")).toBeTruthy();
    expect(screen.queryByText(/buổi 120 phút/)).toBeNull();
  });

  it("an empty result past its expiry is stale too, with 'Tìm lại' (Codex, #274)", async () => {
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => json(202, run([], { expiresAt: "2026-11-28T02:00:00Z" })),
    });
    await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    await press("Tìm gia sư bằng AI");

    expect(await screen.findByText("Kết quả này đã cũ. Tìm lại để có danh sách theo giá và lịch hiện tại.")).toBeTruthy();
    expect(screen.queryByText("Chưa có gia sư đáp ứng đủ điều kiện.")).toBeNull();
    await press("Tìm lại");
    expect(runs(server)).toHaveLength(2);
  });

  it("an empty result of an older version names the conditions of that version, not the new one (Codex, #274)", async () => {
    let stored = need();
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(stored),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => json(202, run([])),
    });
    const { queryClient } = await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    await press("Tìm gia sư bằng AI");
    await screen.findByText("Chưa có gia sư đáp ứng đủ điều kiện.");

    stored = need("CONFIRMED", NEW_VERSION, 4, LONGER);
    await act(async () => {
      await queryClient.refetchQueries();
    });

    expect(
      await screen.findByText("Đây là kết quả của bản nhu cầu cũ, chỉ để đối chiếu. Tìm lại từ bản đang hiệu lực để gửi đề nghị."),
    ).toBeTruthy();
    expect(screen.getByText("• Giá một buổi 90 phút không vượt 400.000 ₫")).toBeTruthy();
    await press("Tìm từ bản mới");
    const second = runs(server)[1];
    expect(await second.json()).toMatchObject({ needVersionId: NEW_VERSION });
  });

  it("a draft need cannot be searched", async () => {
    server = mockApi({ "GET /needs/{needId}": () => withEtag(need("DRAFT", VERSION, 1)), "GET /students": students });
    await renderMatches();

    expect(await screen.findByText("Chưa thể tìm gia sư từ bản nháp.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tìm gia sư bằng AI" })).toBeNull();
  });

  it("AC-UC02-01 keeps the need scoped to its child with a read-only identity", async () => {
    server = mockApi({ "GET /needs/{needId}": () => withEtag(need()), "GET /students": students });
    const { onOtherChild } = await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);

    expect(screen.getByText("Minh An · Lớp 8")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /Đổi con/ })).toBeNull();
    expect(onOtherChild).not.toHaveBeenCalled();
  });

  it("AT14 exposes loading status label and accessible controls", async () => {
    let resolveRun: (res: Response) => void = () => undefined;
    server = mockApi({
      "GET /needs/{needId}": () => withEtag(need()),
      "GET /students": students,
      "POST /needs/{needId}/matching-runs": () => new Promise((resolve) => (resolveRun = resolve)),
    });
    await renderMatches();
    await screen.findByText(`Tìm gia sư cho nhu cầu "${GOAL}"`);
    assertMobileA11y();

    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Tìm gia sư bằng AI" }));
    });
    expect(screen.getByLabelText("Đang tìm gia sư phù hợp")).toBeOnTheScreen();
    assertMobileA11y();

    await act(async () => resolveRun(json(202, run([]))));
    expect(await screen.findByText("Chưa có gia sư đáp ứng đủ điều kiện.")).toBeOnTheScreen();
    assertMobileA11y();
  });
});
