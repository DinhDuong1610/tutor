import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { Candidate, MatchingRun } from "@/features/matching/api";
import type { Need } from "@/features/needs/api";
import { SelectedStudentProvider } from "@/features/students/selection";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Offer } from "../api";
import { ReceivedOfferScreen } from "./ReceivedOfferScreen";
import { ReceivedOffersScreen } from "./ReceivedOffersScreen";
import { SendOfferScreen } from "./SendOfferScreen";

const NOW = () => new Date("2026-11-18T11:00:00Z");
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const NEED_ID = "3d9e6b5a-4c73-4caf-9c65-8f3b2e4d1a32";
const VERSION_ID = "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43";
const RUN_ID = "6a2b9e8d-7fa6-4fdc-8f98-1c6e5b7a4d65";
const TUTOR_ID = "7b3c0f9e-8ab7-40ed-9a09-2d7f6c8b5e01";
const OFFER_ID = "1d2e3f4a-5b6c-4d7e-8f9a-0b1c2d3e4f01";
const OFFER_ID_2 = "1d2e3f4a-5b6c-4d7e-8f9a-0b1c2d3e4f02";

const SCHEDULE = [
  "2026-11-18",
  "2026-11-23",
  "2026-11-25",
  "2026-11-30",
  "2026-12-02",
  "2026-12-07",
  "2026-12-09",
  "2026-12-14",
].map((day) => ({
  start: new Date(`${day}T18:00:00+07:00`).toISOString(),
  end: new Date(`${day}T19:30:00+07:00`).toISOString(),
}));

function makeNeed(draft: Partial<Need["draft"]> = {}): Need {
  return {
    id: NEED_ID,
    studentId: MINH.id,
    revision: 2,
    versionId: VERSION_ID,
    status: "CONFIRMED",
    draft: {
      goal: "Củng cố đại số lớp 8, học chắc căn bản",
      durationMinutes: 90,
      frequencyPer7Days: 2,
      budgetVndSession: 400000,
      cycleStartDate: "2026-11-18",
      teachingMode: "IN_PERSON",
      wardCode: "20195",
      ...draft,
    },
    studentCalendarId: null,
  };
}

function makeRun(tutorTeachingMode: Candidate["tutor"]["teachingMode"] = "BOTH", distanceKm: number | null = 2.4): MatchingRun {
  return {
    id: RUN_ID,
    needVersionId: VERSION_ID,
    mode: "S",
    status: "COMPLETED",
    expiresAt: "2026-11-28T05:00:00Z",
    candidates: [
      {
        tutor: {
          tutorId: TUTOR_ID,
          profileVersionId: "8c4d1a0f-9bc8-41fe-8b1a-3e8a7d9c6f76",
          displayName: "Nguyễn Thị Lan",
          description: "Giảng chậm, bám sát chương trình lớp 8.",
          rateVnd60: 250000,
          experienceMonths: 24,
          experienceLabel: "SELF_DECLARED",
          verificationScopes: ["MATH8_ALGEBRA"],
          teachingMode: tutorTeachingMode,
        },
        rank: 1,
        priceVndSession: 375000,
        commonSchedule: SCHEDULE,
        reasons: ["Dạy trực tiếp trong vùng phục vụ"],
        tutorCalendarVersionId: "9d5e2b1a-0cd9-42af-9c2b-4f9b8e0d7a87",
        distanceKm,
      },
    ],
    failureCode: null,
    studentCalendarVersionId: "0e6f3c2b-1dea-43b0-8d3c-5a0c9f1e8b98",
  };
}

function makeOffer(extra: Partial<Offer> = {}): Offer {
  return {
    id: OFFER_ID,
    needId: NEED_ID,
    needVersionId: VERSION_ID,
    revision: 1,
    state: "PENDING",
    tutorId: TUTOR_ID,
    goalSnapshot: "Củng cố đại số lớp 8, học chắc căn bản",
    durationMinutes: 90,
    frequencyPer7Days: 2,
    cycleStartDate: "2026-11-18",
    rateVnd60: 250000,
    priceVndSession: 375000,
    schedule: SCHEDULE,
    sentAt: "2026-11-18T11:00:00Z",
    expiresAt: "2026-11-20T11:00:00Z",
    reasonCode: null,
    classId: null,
    location: {
      teachingMode: "IN_PERSON",
      wardCode: "20195",
      wardName: "Phường An Đông",
    },
    ...extra,
  };
}

const press = (name: string) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const pressInSheet = (name: string) =>
  act(async () => {
    const buttons = screen.getAllByRole("button", { name });
    fireEvent.press(buttons[buttons.length - 1]);
  });

const withEtag = (body: unknown, revision = 1) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json", ETag: `"${revision}"` },
  });

const divisionRoutes = {
  "GET /admin-divisions": (request: Request) => {
    const codes = (new URL(request.url).searchParams.get("codes") ?? "").split(",").filter(Boolean);
    const catalog = [
      { code: "20195", name: "Phường An Đông", level: "WARD", provinceCode: "01", parentCode: "01" },
      { code: "01", name: "Thành phố Hà Nội", level: "PROVINCE", provinceCode: null, parentCode: null },
    ];
    return json(200, {
      items: codes.length > 0 ? catalog.filter((d) => codes.includes(d.code)) : catalog,
      nextCursor: null,
    });
  },
};

describe("CR-017 PH08 & GS05 offer location flows", () => {
  it("PH08 shows ward + distance box and sends teachingMode=IN_PERSON for an in-person need", async () => {
    const currentNeed = makeNeed({ teachingMode: "IN_PERSON", wardCode: "20195" });
    const api = mockApi({
      ...divisionRoutes,
      "GET /matching-runs/{runId}": () => json(200, makeRun("IN_PERSON", 2.4)),
      "GET /needs/{needId}": () => withEtag(currentNeed, 2),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "POST /needs/{needId}/offers": () => json(201, makeOffer()),
    });

    await renderScreen(
      <SelectedStudentProvider>
        <SendOfferScreen
          needId={NEED_ID}
          runId={RUN_ID}
          tutorId={TUTOR_ID}
          onBack={jest.fn()}
          onFindAgain={jest.fn()}
          onEdit={jest.fn()}
          onViewOffers={jest.fn()}
          onOtherChild={jest.fn()}
          onManageStudents={jest.fn()}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    expect(
      await screen.findByText("⌖ Học tại Phường An Đông, Thành phố Hà Nội · khoảng 2,4 km (ước lượng)"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Gia sư nhận đề nghị sẽ thấy tên xã/phường của con, không thấy số nhà. Địa chỉ chi tiết chỉ trao đổi sau khi chốt lớp."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("HÌNH THỨC CỦA LỚP")).toBeNull();
    expect(screen.getByText("8 buổi · Học trực tiếp")).toBeOnTheScreen();
    assertMobileA11y();

    await press("Gửi đề nghị cho Nguyễn Thị Lan");
    await pressInSheet("Gửi đề nghị");

    expect(await screen.findByText("Đã gửi đề nghị cho Nguyễn Thị Lan.")).toBeOnTheScreen();
    const sentReq = api.requests.find((r) => r.method === "POST" && r.url.endsWith(`/needs/${NEED_ID}/offers`));
    expect(await sentReq?.json()).toMatchObject({ teachingMode: "IN_PERSON" });
  });

  it("PH08 disables Trực tiếp when BOTH need faces an ONLINE-only tutor", async () => {
    const bothNeed = makeNeed({ teachingMode: "BOTH", wardCode: "20195" });
    const api = mockApi({
      ...divisionRoutes,
      "GET /matching-runs/{runId}": () => json(200, makeRun("ONLINE", null)),
      "GET /needs/{needId}": () => withEtag(bothNeed, 2),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "POST /needs/{needId}/offers": () =>
        json(201, makeOffer({ location: { teachingMode: "ONLINE", wardCode: null, wardName: null } })),
    });

    await renderScreen(
      <SelectedStudentProvider>
        <SendOfferScreen
          needId={NEED_ID}
          runId={RUN_ID}
          tutorId={TUTOR_ID}
          onBack={jest.fn()}
          onFindAgain={jest.fn()}
          onEdit={jest.fn()}
          onViewOffers={jest.fn()}
          onOtherChild={jest.fn()}
          onManageStudents={jest.fn()}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    expect(await screen.findByText("HÌNH THỨC CỦA LỚP")).toBeOnTheScreen();
    expect(screen.getByText("Nhu cầu chọn cả hai")).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Trực tiếp" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Trực tuyến" }).props.accessibilityState?.selected).toBe(true);
    expect(screen.getByText("Gia sư chỉ nhận dạy trực tuyến.")).toBeOnTheScreen();
    expect(screen.queryByText(/⌖ Học tại/)).toBeNull();
    assertMobileA11y();

    await press("Gửi đề nghị cho Nguyễn Thị Lan");
    await pressInSheet("Gửi đề nghị");
    expect(await screen.findByText("Đã gửi đề nghị cho Nguyễn Thị Lan.")).toBeOnTheScreen();
    const sentReq = api.requests.find((r) => r.method === "POST" && r.url.endsWith(`/needs/${NEED_ID}/offers`));
    expect(await sentReq?.json()).toMatchObject({ teachingMode: "ONLINE" });
  });

  it("PH08 lets parent choose Trực tiếp on BOTH need when tutor teaches BOTH", async () => {
    const bothNeed = makeNeed({ teachingMode: "BOTH", wardCode: "20195" });
    const api = mockApi({
      ...divisionRoutes,
      "GET /matching-runs/{runId}": () => json(200, makeRun("BOTH", 0.5)),
      "GET /needs/{needId}": () => withEtag(bothNeed, 2),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "POST /needs/{needId}/offers": () => json(201, makeOffer()),
    });

    await renderScreen(
      <SelectedStudentProvider>
        <SendOfferScreen
          needId={NEED_ID}
          runId={RUN_ID}
          tutorId={TUTOR_ID}
          onBack={jest.fn()}
          onFindAgain={jest.fn()}
          onEdit={jest.fn()}
          onViewOffers={jest.fn()}
          onOtherChild={jest.fn()}
          onManageStudents={jest.fn()}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    await screen.findByText("HÌNH THỨC CỦA LỚP");
    expect(screen.getByText("8 buổi · Học trực tuyến")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Trực tiếp" })));

    expect(
      await screen.findByText("⌖ Học tại Phường An Đông, Thành phố Hà Nội · dưới 1 km (ước lượng)"),
    ).toBeOnTheScreen();
    expect(screen.getByText("8 buổi · Học trực tiếp")).toBeOnTheScreen();

    await press("Gửi đề nghị cho Nguyễn Thị Lan");
    await pressInSheet("Gửi đề nghị");
    expect(await screen.findByText("Đã gửi đề nghị cho Nguyễn Thị Lan.")).toBeOnTheScreen();
    const sentReq = api.requests.find((r) => r.method === "POST" && r.url.endsWith(`/needs/${NEED_ID}/offers`));
    expect(await sentReq?.json()).toMatchObject({ teachingMode: "IN_PERSON" });
  });

  it("GS05 ReceivedOfferScreen shows IN_PERSON ward box, signature, and hides house number", async () => {
    const inPersonOffer = makeOffer();
    mockApi({
      "GET /offers/{offerId}": () => withEtag(inPersonOffer, 1),
    });

    await renderScreen(
      <ReceivedOfferScreen
        offerId={OFFER_ID}
        onBack={jest.fn()}
        onOpenClass={jest.fn()}
        onOffers={jest.fn()}
        now={NOW}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Lớp Toán 8, đại số · Học trực tiếp")).toBeOnTheScreen();
    expect(screen.getByText("⌖ Học trực tiếp tại Phường An Đông")).toBeOnTheScreen();
    expect(screen.getByText("Số nhà trao đổi sau khi chốt lớp. Lịch đã tính 30 phút đệm di chuyển của bạn.")).toBeOnTheScreen();
    expect(screen.getByText("Học sinh Lớp 8 · Học trực tiếp (250k / 60 phút)")).toBeOnTheScreen();
    assertMobileA11y();
  });

  it.each([45, 0])(
    "GS05 ReceivedOfferScreen reads Offer.travelBufferMinutes (%i) when present",
    async (travelBufferMinutes) => {
      const inPersonOffer = makeOffer({ travelBufferMinutes });
      mockApi({
        "GET /offers/{offerId}": () => withEtag(inPersonOffer, 1),
      });

      await renderScreen(
        <ReceivedOfferScreen
          offerId={OFFER_ID}
          onBack={jest.fn()}
          onOpenClass={jest.fn()}
          onOffers={jest.fn()}
          now={NOW}
        />,
        { session: fakeSession("TUTOR") },
      );

      expect(
        await screen.findByText(
          `Số nhà trao đổi sau khi chốt lớp. Lịch đã tính ${travelBufferMinutes} phút đệm di chuyển của bạn.`,
        ),
      ).toBeOnTheScreen();
      assertMobileA11y();
    },
  );

  it("GS05 ReceivedOfferScreen falls back to 30 minutes when travelBufferMinutes is null", async () => {
    const inPersonOffer = makeOffer({ travelBufferMinutes: null });
    mockApi({
      "GET /offers/{offerId}": () => withEtag(inPersonOffer, 1),
    });

    await renderScreen(
      <ReceivedOfferScreen
        offerId={OFFER_ID}
        onBack={jest.fn()}
        onOpenClass={jest.fn()}
        onOffers={jest.fn()}
        now={NOW}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(
      await screen.findByText("Số nhà trao đổi sau khi chốt lớp. Lịch đã tính 30 phút đệm di chuyển của bạn."),
    ).toBeOnTheScreen();
  });

  it("GS05 ReceivedOffersScreen formats location on each offer card", async () => {
    const offers = [
      makeOffer({ id: OFFER_ID, goalSnapshot: "Lớp học trực tiếp tại nhà" }),
      makeOffer({
        id: OFFER_ID_2,
        goalSnapshot: "Lớp ôn tập trực tuyến",
        location: { teachingMode: "ONLINE", wardCode: null, wardName: null },
      }),
    ];
    mockApi({
      "GET /me/offers": () => json(200, { items: offers, nextCursor: null }),
    });

    await renderScreen(
      <ReceivedOffersScreen
        onBack={jest.fn()}
        onOpenOffer={jest.fn()}
        onOpenClass={jest.fn()}
        now={NOW}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Học trực tiếp · Phường An Đông")).toBeOnTheScreen();
    expect(screen.getByText("Học trực tuyến")).toBeOnTheScreen();
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Xem đề nghị:/ })).toHaveLength(2));
    assertMobileA11y();
  });
});
