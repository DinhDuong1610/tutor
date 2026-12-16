import { act, fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { json, mockApi } from "@/shared/test/mockApi";
import { preloadRoutes } from "@/shared/test/preloadRoutes";
import { clearStore, fakeSession, storeSession } from "@/shared/test/session";

const TUTOR_ID = "7b3c0f9e-8ab7-40ed-9a09-2d7f6c8b5e01";
const NEED_ID = "3d9e6b5a-4c73-4caf-9c65-8f3b2e4d1a32";
const VERSION_ID = "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43";
const RUN_ID = "6a2b9e8d-7fa6-4fdc-8f98-1c6e5b7a4d65";
const STUDENT_ID = "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10";

const SCHEDULE = [0, 7, 14, 21].flatMap((offset) =>
  [30, 32].map((day) => ({
    start: new Date(Date.UTC(2026, 10, day + offset, 11, 0)).toISOString(),
    end: new Date(Date.UTC(2026, 10, day + offset, 12, 30)).toISOString(),
  })),
);

beforeAll(preloadRoutes, 120_000);

describe("U5 PH07 direct route", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("reads the tutor account id without undefined matching calls, then returns to needs", async () => {
    clearStore();
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /tutors/{tutorId}/public-profile": () => json(200, {
        tutorId: TUTOR_ID,
        profileVersionId: "8c4d1a0f-9bc8-41fe-8b1a-3e8a7d9c6f76",
        displayName: "Gia sư thử nghiệm",
        description: "Dạy đại số.",
        rateVnd60: 250000,
        experienceMonths: 24,
        experienceLabel: "SELF_DECLARED",
        verificationScopes: ["MATH8_ALGEBRA"],
      }),
      "GET /students": () => json(200, { items: [], nextCursor: null }),
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/tutors/${TUTOR_ID}` });
    expect(await screen.findByRole("header", { name: "Gia sư thử nghiệm" })).toBeOnTheScreen();
    expect(server.requests.map((r) => new URL(r.url).pathname)).toEqual([`/api/v1/tutors/${TUTOR_ID}/public-profile`]);
    expect(new URL(server.requests[0].url).search).toBe("");
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/needs");
    expect(await screen.findByRole("header", { name: "Nhu cầu học tập" })).toBeOnTheScreen();
    expect(server.unexpected).toEqual([]);
  });

  it("passes runId query to getTutorPublic when opening PH07 from PH06", async () => {
    clearStore();
    storeSession(fakeSession("PARENT"));
    const tutorPublic = {
      tutorId: TUTOR_ID,
      profileVersionId: "8c4d1a0f-9bc8-41fe-8b1a-3e8a7d9c6f76",
      displayName: "Nguyễn Thị Lan",
      description: "Dạy đại số.",
      rateVnd60: 250000,
      experienceMonths: 24,
      experienceLabel: "SELF_DECLARED" as const,
      verificationScopes: ["MATH8_ALGEBRA"],
    };
    const matchingRun = {
      id: RUN_ID,
      needVersionId: VERSION_ID,
      mode: "S" as const,
      status: "COMPLETED" as const,
      expiresAt: "2027-12-31T05:00:00Z",
      candidates: [
        {
          tutor: tutorPublic,
          rank: 1,
          priceVndSession: 375000,
          commonSchedule: SCHEDULE,
          reasons: ["Kinh nghiệm 24 tháng (tự khai)."],
          tutorCalendarVersionId: "9d5e2b1a-0cd9-42af-9c2b-4f9b8e0d7a87",
        },
      ],
      failureCode: null,
      studentCalendarVersionId: "0e6f3c2b-1dea-43b0-8d3c-5a0c9f1e8b98",
    };
    const needBody = {
      id: NEED_ID,
      studentId: STUDENT_ID,
      revision: 2,
      versionId: VERSION_ID,
      status: "CONFIRMED",
      draft: {
        goal: "Toán 8: hằng đẳng thức",
        teachingMode: "ONLINE",
        durationMinutes: 90,
        frequencyPer7Days: 2,
        budgetVndSession: 400000,
        cycleStartDate: "2026-11-30",
      },
      studentCalendarId: null,
    };

    server = mockApi({
      "GET /needs/{needId}": () =>
        new Response(JSON.stringify(needBody), { status: 200, headers: { "Content-Type": "application/json", ETag: '"2"' } }),
      "GET /students": () =>
        json(200, { items: [{ id: STUDENT_ID, displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" }], nextCursor: null }),
      "POST /needs/{needId}/matching-runs": () => json(202, matchingRun),
      "GET /matching-runs/{runId}": () => json(200, matchingRun),
      "GET /tutors/{tutorId}/public-profile": () => json(200, tutorPublic),
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
    });

    await renderRouter("./src/app", { initialUrl: `/parent/needs/${NEED_ID}/matches` });
    expect(await screen.findByText("Nguyễn Thị Lan")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem chi tiết Nguyễn Thị Lan" })));
    expect(screen).toHavePathname(`/parent/tutors/${TUTOR_ID}`);
    expect(await screen.findByRole("header", { name: "Nguyễn Thị Lan" })).toBeOnTheScreen();

    const profileReq = server.requests.find((r) => new URL(r.url).pathname === `/api/v1/tutors/${TUTOR_ID}/public-profile`);
    expect(profileReq).toBeTruthy();
    expect(new URL(profileReq!.url).searchParams.get("runId")).toBe(RUN_ID);
    expect(server.unexpected).toEqual([]);
  });
});
