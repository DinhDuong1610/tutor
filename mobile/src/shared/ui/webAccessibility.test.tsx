import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { renderToString } from "react-dom/server";
import { LEARNING_GOAL_OPTIONS } from "@/shared/cr017Labels";
import { BrandMark } from "./BrandMark";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import { CycleStrip } from "./CycleStrip";
import { DivisionPicker } from "./DivisionPicker";
import { FileRow } from "./FileRow";
import { Icon } from "./Icon";
import { LinkButton } from "./LinkButton";
import { MultiChoiceChips } from "./MultiChoiceChips";
import { NavigationBar } from "./NavigationBar";
import { Notice } from "./Notice";
import { QueryScreen } from "./QueryScreen";
import { SectionHeader } from "./SectionHeader";
import { SegmentTabs } from "./SegmentTabs";
import { SessionCard } from "./SessionCard";
import { StatusLabel } from "./StatusLabel";
import { StickyActionBar } from "./StickyActionBar";
import { StudentChip, StudentPill, StudentSwitcher } from "./StudentSwitcher";
import { TeachingAreaInput } from "./TeachingAreaInput";
import { TeachingModeSelector } from "./TeachingModeSelector";
import { TextField } from "./TextField";
import { TimeChip } from "./TimeChip";
import { TopAppBar } from "./TopAppBar";
import { VerificationLabel } from "./VerificationLabel";
import { WashiNoteCard } from "./WashiNoteCard";
import { ProgressRing } from "./ProgressRing";

type MockWebShapeCtor = {
  new (props: Record<string, unknown>): React.Component & { tag: string };
};

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual<{ View: React.ComponentType<Record<string, unknown>> }>("react-native-web");
  const mockReact = jest.requireActual<typeof import("react")>("react");
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
    SafeAreaView: ({ children, ...rest }: Record<string, unknown> & { children?: React.ReactNode }) =>
      mockReact.createElement(View, rest, children),
    SafeAreaInsetsContext: mockReact.createContext({ top: 0, left: 0, right: 0, bottom: 0 }),
    useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
  };
});
jest.mock("react-native-svg", () => {
  const { WebShape } = jest.requireActual<{ WebShape: MockWebShapeCtor }>(
    "react-native-svg/lib/commonjs/web/WebShape",
  );
  class Svg extends WebShape {
    tag = "svg";
  }
  class Path extends WebShape {
    tag = "path";
  }
  class Circle extends WebShape {
    tag = "circle";
  }
  return { __esModule: true, default: Svg, Svg, Path, Circle };
});

describe("Web DOM accessibility props", () => {
  it("renders BrandMark, Icon, and shared paper components through react-native-web and react-dom/server without React prop warnings", () => {
    const warnings: string[] = [];
    const errorSpy = jest.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      warnings.push(args.map(String).join(" "));
    });
    const warnSpy = jest.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
      warnings.push(args.map(String).join(" "));
    });

    let html = "";
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    try {
      html = renderToString(
        <QueryClientProvider client={queryClient}>
          <BrandMark />
          <ProgressRing size={76} progress={0.5} label="2/4" tone="success" accessibilityLabel="2 trên 4 buổi đã xác nhận" />
          <Icon name="info" />
          <Icon name="info" label="Thông tin" />
          <Notice tone="warning" title="Lưu ý" message="Nội dung" />
          <Notice tone="warn" variant="inline" body="Nhắc nhỏ" />
          <StatusLabel label="Sẵn sàng" tone="success" icon="check_circle" />
          <NavigationBar
            tabs={[
              { key: "home", label: "Tổng quan", icon: "home", activeIcon: "home_fill" },
              { key: "search", label: "Tìm gia sư", icon: "search" },
              { key: "classes", label: "Lớp học", icon: "event" },
              { key: "notifications", label: "Thông báo", icon: "notifications", unread: 2 },
              { key: "account", label: "Tài khoản", icon: "person" },
            ]}
            selectedKey="home"
            onSelect={() => undefined}
          />
          <TopAppBar title="Tiêu đề" onBack={() => undefined} />
          <SectionHeader index="01" title="Mục" meta="1" />
          <Button title="Lưu" onPress={() => undefined} busy />
          <Button label="Xóa" variant="dangerOutline" size="sm" onPress={() => undefined} />
          <Checkbox label="Đồng ý" checked onToggle={() => undefined} error="Thiếu" />
          <LinkButton title="Quên mật khẩu?" onPress={() => undefined} />
          <TextField label="Email" value="" onChangeText={() => undefined} error="Sai" />
          <TextField label="Mật khẩu" variant="form" value="" onChangeText={() => undefined} secureTextEntry passwordToggle />
          <SegmentTabs tabs={[{ key: "a", label: "A" }]} selectedKey="a" onSelect={() => undefined} />
          <SegmentTabs variant="tile" tabs={[{ key: "a", label: "A" }, { key: "b", label: "B" }]} selectedKey="a" onSelect={() => undefined} />
          <MultiChoiceChips label="Mục tiêu" options={LEARNING_GOAL_OPTIONS} value={["FOUNDATION"]} maxSelected={3} onChange={() => undefined} />
          <TeachingModeSelector value="BOTH" onChange={() => undefined} />
          <DivisionPicker label="Xã/Phường" value="26734" selectedName="Phường Bến Nghé" onSelect={() => undefined} />
          <TeachingAreaInput value={{ kind: "RADIUS", radiusKm: 10 }} onChange={() => undefined} />
          <SessionCard
            variant="scheduled"
            date={{ weekday: "T2", day: "1", month: "Th1" }}
            time="18:00"
            detail="Buổi 1"
            onPress={() => undefined}
          />
          <StudentChip name="Minh An" grade={8} onPress={() => undefined} />
          <StudentPill name="Minh An" grade={8} />
          <StudentSwitcher
            choices={[{ id: "1", label: "An, lớp 8", name: "An", detail: "Lớp 8" }]}
            selectedId="1"
            onSelect={() => undefined}
            onManage={() => undefined}
          />
          <StudentSwitcher
            variant="chip"
            choices={[{ id: "1", label: "An, lớp 8", name: "An", detail: "Lớp 8" }]}
            selectedId="1"
            onSelect={() => undefined}
            onManage={() => undefined}
          />
          <StickyActionBar
            summary={{ left: "Tổng", right: "Sẵn sàng" }}
            secondary={{ label: "Hủy", onPress: () => undefined }}
            primary={{ label: "Xác nhận", onPress: () => undefined }}
          />
          <TimeChip label="18:00–19:30" variant="effective" day="Thứ 2" onRemove={() => undefined} />
          <CycleStrip heading="Chu kỳ" caption="2 buổi/tuần" perWeek={2} />
          <FileRow name="hoc-lieu.pdf" detail="PDF, 1,2 MB" state="ready" />
          <VerificationLabel kind="verified" text="Toán 8 đại số" />
          <VerificationLabel kind="verified" scope="MATH8_ALGEBRA" variant="pill" />
          <QueryScreen
            title="Danh sách"
            query={{ isPending: true, isError: false, error: null, data: undefined, refetch: () => undefined }}
          >
            {() => null}
          </QueryScreen>
          <WashiNoteCard
            title="Nhật ký"
            sections={[{ label: "Nội dung", value: "Đại số" }]}
            signature="Gia sư"
          />
          <WashiNoteCard
            title="Ghi chú"
            icon="edit"
            meta="15/11"
            quote="Con làm bài đều"
            tags={["Toán 8"]}
            footer={{ signature: "Gia sư", tag: { label: "Đã duyệt" } }}
          />
        </QueryClientProvider>,
      );
    } finally {
      queryClient.clear();
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }

    expect(warnings).toEqual([]);
    expect(html).toContain("<svg");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Thông tin"');
    expect(html).not.toMatch(/accessible=|accessibilityelementshidden=|importantforaccessibility=/i);
  });
});
