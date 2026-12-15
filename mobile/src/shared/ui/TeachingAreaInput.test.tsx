import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { createQueryClient } from "@/shared/api/queryClient";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi } from "@/shared/test/mockApi";
import { TeachingAreaInput } from "./TeachingAreaInput";

const HCM = { code: "79", name: "Thành phố Hồ Chí Minh", level: "PROVINCE", provinceCode: null } as const;
const BEN_NGHE = { code: "26734", name: "Phường Bến Nghé", level: "WARD", provinceCode: "79" } as const;

function wrap(ui: ReactNode) {
  const client = createQueryClient();
  const defaults = client.getDefaultOptions();
  client.setDefaultOptions({
    queries: { ...defaults.queries, retry: false, gcTime: Infinity },
    mutations: { ...defaults.mutations, gcTime: Infinity },
  });
  return {
    client,
    element: (
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <QueryClientProvider client={client}>{ui}</QueryClientProvider>
      </SafeAreaProvider>
    ),
  };
}

describe("TeachingAreaInput", () => {
  let server: ReturnType<typeof mockApi>;
  let activeClient: ReturnType<typeof createQueryClient> | null = null;
  afterEach(() => {
    activeClient?.clear();
    activeClient = null;
    server.restore();
  });

  it("edits RADIUS 1..30 km with Stepper and preset chips", async () => {
    server = mockApi({});
    const onChange = jest.fn();
    const { client, element } = wrap(<TeachingAreaInput value={{ kind: "RADIUS", radiusKm: 10 }} onChange={onChange} />);
    activeClient = client;
    await render(element);

    expect(screen.getByRole("adjustable", { name: "10 km" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bán kính 10 km" })).toBeTruthy();
    assertMobileA11y({ requireHeader: false });

    await fireEvent.press(screen.getByLabelText("Tăng"));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "RADIUS", radiusKm: 11 });

    await fireEvent.press(screen.getByRole("button", { name: "Bán kính 30 km" }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "RADIUS", radiusKm: 30 });
  });

  it("switches to LIST mode, adds unique provinces/wards via DivisionPicker, and removes chips", async () => {
    server = mockApi({
      "GET /admin-divisions": (request) => {
        const provinceCode = new URL(request.url).searchParams.get("provinceCode");
        if (!provinceCode) {
          return json(200, { catalogVersion: "2025-07-v1", items: [HCM], nextCursor: null });
        }
        return json(200, { catalogVersion: "2025-07-v1", items: [BEN_NGHE], nextCursor: null });
      },
    });

    const onChange = jest.fn();
    const first = wrap(<TeachingAreaInput value={{ kind: "RADIUS", radiusKm: 10 }} onChange={onChange} />);
    activeClient = first.client;
    const { rerender } = await render(first.element);

    await act(async () => {
      fireEvent.press(screen.getByRole("radio", { name: "Chọn tỉnh, xã/phường" }));
    });
    expect(onChange).toHaveBeenLastCalledWith({ kind: "LIST", divisionCodes: [] });

    await rerender(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <QueryClientProvider client={first.client}>
          <TeachingAreaInput value={{ kind: "LIST", divisionCodes: [] }} onChange={onChange} />
        </QueryClientProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByText("Chưa chọn tỉnh hoặc xã/phường nào.")).toBeOnTheScreen();

    // Pick a ward via DivisionPicker
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: /Thêm tỉnh hoặc xã\/phường/ }));
    });
    const hcmBtn = await screen.findByRole("button", { name: "Thành phố Hồ Chí Minh" });
    await act(async () => {
      fireEvent.press(hcmBtn);
    });
    const wardBtn = await screen.findByRole("button", { name: "Phường Bến Nghé, Thành phố Hồ Chí Minh" });
    await act(async () => {
      fireEvent.press(wardBtn);
    });
    expect(onChange).toHaveBeenLastCalledWith({ kind: "LIST", divisionCodes: ["26734"] });

    await rerender(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <QueryClientProvider client={first.client}>
          <TeachingAreaInput value={{ kind: "LIST", divisionCodes: ["26734"] }} onChange={onChange} />
        </QueryClientProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByText("Đã chọn 1/50")).toBeOnTheScreen();
    expect(screen.getByText("Phường Bến Nghé, Thành phố Hồ Chí Minh")).toBeOnTheScreen();
    assertMobileA11y({ requireHeader: false });

    // Remove the selected division
    await fireEvent.press(screen.getByRole("button", { name: "Xóa Phường Bến Nghé, Thành phố Hồ Chí Minh" }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "LIST", divisionCodes: [] });
  });

  it("disables edits and surfaces error messages", async () => {
    server = mockApi({});
    const onChange = jest.fn();
    const { client, element } = wrap(
      <TeachingAreaInput
        value={{ kind: "LIST", divisionCodes: ["79"] }}
        divisionNames={{ "79": "Thành phố Hồ Chí Minh" }}
        disabled
        error="Chọn ít nhất một khu vực."
        onChange={onChange}
      />,
    );
    activeClient = client;
    await render(element);

    expect(screen.getByRole("alert")).toHaveTextContent("Lỗi: Chọn ít nhất một khu vực.");
    expect(screen.getByText("Thành phố Hồ Chí Minh")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Xóa Thành phố Hồ Chí Minh" }));
    expect(onChange).not.toHaveBeenCalled();
    assertMobileA11y({ requireHeader: false });
  });
});
