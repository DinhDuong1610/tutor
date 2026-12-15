import { act, fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { json, mockApi } from "@/shared/test/mockApi";
import { preloadRoutes } from "@/shared/test/preloadRoutes";
import { clearStore, fakeSession, storeSession } from "@/shared/test/session";

const TUTOR_ID = "7b3c0f9e-8ab7-40ed-9a09-2d7f6c8b5e01";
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
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/needs");
    expect(await screen.findByRole("header", { name: "Nhu cầu học tập" })).toBeOnTheScreen();
    expect(server.unexpected).toEqual([]);
  });
});
