import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { createQueryClient } from "@/shared/api/queryClient";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { DivisionPicker } from "./DivisionPicker";

const HANOI = { code: "01", name: "Thành phố Hà Nội", level: "PROVINCE", provinceCode: null } as const;
const HCM = { code: "79", name: "Thành phố Hồ Chí Minh", level: "PROVINCE", provinceCode: null } as const;
const BEN_NGHE = { code: "26734", name: "Phường Bến Nghé", level: "WARD", provinceCode: "79" } as const;
const DAKAO = { code: "26737", name: "Phường Đa Kao", level: "WARD", provinceCode: "79" } as const;
const TAN_DINH = { code: "26740", name: "Phường Tân Định", level: "WARD", provinceCode: "79" } as const;

function wrap(ui: ReactNode) {
  const client = createQueryClient();
  const defaults = client.getDefaultOptions();
  client.setDefaultOptions({
    queries: { ...defaults.queries, retry: false, gcTime: Infinity },
    mutations: { ...defaults.mutations, gcTime: Infinity },
  });
  return (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe("DivisionPicker", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("M11-fix restores province for saved ward and clears ward when province changes", async () => {
    const onClear = jest.fn();
    const onSelect = jest.fn();
    server = mockApi({ "GET /admin-divisions": (request) => {
      const url = new URL(request.url);
      const codes = url.searchParams.get("codes");
      const items = codes === "26734" ? [BEN_NGHE] : codes === "79" ? [HCM] : url.searchParams.get("provinceCode") === "79" ? [BEN_NGHE] : [HANOI, HCM];
      return json(200, { catalogVersion: "2025-07-v1", items, nextCursor: null });
    } });
    const { rerender } = await render(wrap(<DivisionPicker splitFields label="Nơi học" value="26734" selectedName="Phường Bến Nghé, Thành phố Hồ Chí Minh" onSelect={onSelect} onClear={onClear} />));
    await screen.findByRole("button", { name: "Tỉnh/thành phố: Thành phố Hồ Chí Minh" });
    await fireEvent.press(screen.getByRole("button", { name: "Xã/phường: Phường Bến Nghé, Thành phố Hồ Chí Minh" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Phường Bến Nghé, Thành phố Hồ Chí Minh" }));
    expect(onSelect).toHaveBeenCalledWith({ code: "26734", division: BEN_NGHE, province: HCM });
    await fireEvent.press(screen.getByRole("button", { name: "Tỉnh/thành phố: Thành phố Hồ Chí Minh" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Thành phố Hà Nội" }));
    expect(onClear).toHaveBeenCalledTimes(1);
    await rerender(wrap(<DivisionPicker splitFields label="Nơi học" value={null} onSelect={onSelect} onClear={onClear} />));
    expect(screen.getByRole("button", { name: "Tỉnh/thành phố: Thành phố Hà Nội" })).toBeOnTheScreen();
    expect(server.requests.some((request) => new URL(request.url).searchParams.get("provinceCode") === "79")).toBe(true);
    expect(server.unexpected).toEqual([]);
  });

  it("picks province then paginated/searched ward from listAdminDivisions without requesting while closed", async () => {
    server = mockApi({
      "GET /admin-divisions": (request) => {
        const url = new URL(request.url);
        const provinceCode = url.searchParams.get("provinceCode");
        const cursor = url.searchParams.get("cursor");
        if (!provinceCode) {
          return json(200, { catalogVersion: "2025-07-v1", items: [HANOI, HCM], nextCursor: null });
        }
        expect(provinceCode).toBe("79");
        if (!cursor) {
          return json(200, { catalogVersion: "2025-07-v1", items: [BEN_NGHE, DAKAO], nextCursor: "w2" });
        }
        expect(cursor).toBe("w2");
        return json(200, { catalogVersion: "2025-07-v1", items: [TAN_DINH], nextCursor: null });
      },
    });

    const onSelect = jest.fn();
    await render(wrap(<DivisionPicker label="Xã/Phường học viên" value={null} onSelect={onSelect} />));

    // Must not fetch until opened.
    expect(server.requests).toHaveLength(0);
    assertMobileA11y({ requireHeader: false });

    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: /Xã\/Phường học viên/ }));
    });

    expect(await screen.findByText("Thành phố Hồ Chí Minh")).toBeOnTheScreen();

    // Vietnamese diacritic-insensitive search filters provinces.
    await fireEvent.changeText(screen.getByLabelText("Tìm tỉnh, thành phố"), "ho chi minh");
    expect(screen.queryByText("Thành phố Hà Nội")).toBeNull();
    expect(screen.getByText("Thành phố Hồ Chí Minh")).toBeOnTheScreen();

    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Thành phố Hồ Chí Minh" }));
    });

    expect(await screen.findByText("Phường Bến Nghé")).toBeOnTheScreen();
    expect(screen.getByText("Phường Đa Kao")).toBeOnTheScreen();
    expect(screen.queryByText("Phường Tân Định")).toBeNull();

    // Load next cursor page of wards.
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Tải thêm" }));
    });
    expect(await screen.findByText("Phường Tân Định")).toBeOnTheScreen();

    // Search ward without diacritics and select.
    await fireEvent.changeText(screen.getByLabelText("Tìm xã, phường"), "tan dinh");
    expect(screen.queryByText("Phường Bến Nghé")).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Phường Tân Định, Thành phố Hồ Chí Minh" }));
    });

    expect(onSelect).toHaveBeenCalledWith({
      code: "26740",
      division: TAN_DINH,
      province: HCM,
    });
    expect(server.unexpected).toEqual([]);
  });

  it("supports direct province selection when allowProvinceSelection is enabled and shows error retry", async () => {
    let failOnce = true;
    server = mockApi({
      "GET /admin-divisions": (request) => {
        const url = new URL(request.url);
        if (!url.searchParams.get("provinceCode")) {
          if (failOnce) {
            failOnce = false;
            return problem(503, "SERVICE_BUSY", "Tạm gián đoạn.");
          }
          return json(200, { catalogVersion: "2025-07-v1", items: [HCM], nextCursor: null });
        }
        return json(200, { catalogVersion: "2025-07-v1", items: [BEN_NGHE], nextCursor: null });
      },
    });

    const onSelect = jest.fn();
    await render(
      wrap(
        <DivisionPicker
          label="Khu vực dạy"
          value={null}
          allowProvinceSelection
          onSelect={onSelect}
        />,
      ),
    );

    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: /Khu vực dạy/ }));
    });

    expect(await screen.findByText("Không tải được danh sách tỉnh, thành phố.")).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Thử lại" }));
    });

    expect(await screen.findByText("Thành phố Hồ Chí Minh")).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Thành phố Hồ Chí Minh" }));
    });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Chọn toàn Thành phố Hồ Chí Minh" })).toBeOnTheScreen(),
    );
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Chọn toàn Thành phố Hồ Chí Minh" }));
    });

    expect(onSelect).toHaveBeenCalledWith({
      code: "79",
      division: HCM,
    });
  });

  it("shows pre-filled selectedName and allows clearing when onClear is provided", async () => {
    server = mockApi({});
    const onClear = jest.fn();
    await render(
      wrap(
        <DivisionPicker
          label="Xã/Phường gốc"
          value="26734"
          selectedName="Phường Bến Nghé, Thành phố Hồ Chí Minh"
          onSelect={jest.fn()}
          onClear={onClear}
        />,
      ),
    );

    expect(screen.getByText("Phường Bến Nghé, Thành phố Hồ Chí Minh")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Xóa xã/phường gốc" }));
    expect(onClear).toHaveBeenCalledTimes(1);
    assertMobileA11y({ requireHeader: false });
  });
});
