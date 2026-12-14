import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ApiError, UnknownOutcomeError } from "@/shared/api/errors";
import { Button, buttonStyle } from "./Button";
import { BrandMark } from "./BrandMark";
import { Checkbox } from "./Checkbox";
import { CommandStatus } from "./CommandStatus";
import { CycleStrip } from "./CycleStrip";
import { Icon } from "./Icon";
import { LinkButton } from "./LinkButton";
import { SessionCard } from "./SessionCard";
import { QueryScreen } from "./QueryScreen";
import { SectionHeader } from "./SectionHeader";
import { SegmentTabs } from "./SegmentTabs";
import { NavigationBar, type NavigationTab } from "./NavigationBar";
import { Notice } from "./Notice";
import { PaperCard } from "./PaperCard";
import { StatusLabel } from "./StatusLabel";
import { StickyActionBar } from "./StickyActionBar";
import { TextField } from "./TextField";
import { TimeChip } from "./TimeChip";
import { TopAppBar } from "./TopAppBar";
import { WashiNoteCard } from "./WashiNoteCard";
import { colors, fonts, radius, shadows, typography } from "./theme";

const problem = (status: number, title = "Không được phép.") =>
  new ApiError({
    type: "urn:tutorbridge:problem:TEST",
    title,
    status,
    code: "TEST",
    detail: title,
    traceId: "0123456789abcdef0123456789abcdef",
  });

/** The client of the last `wrap`, so a test can refresh what a screen loaded. */
let lastClient = new QueryClient();

function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  lastClient = client;
  return (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Probe({ load }: { load: () => Promise<string[]> }) {
  const query = useQuery({ queryKey: ["probe"], queryFn: load });
  return (
    <QueryScreen title="Hồ sơ các con" query={query} empty={{ when: (items) => items.length === 0, message: "Chưa có hồ sơ con nào." }}>
      {(items) => items.map((item) => <Text key={item}>{item}</Text>)}
    </QueryScreen>
  );
}

describe("QueryScreen", () => {
  it("shows loading, then the data", async () => {
    let resolve: (items: string[]) => void = () => undefined;
    await render(wrap(<Probe load={() => new Promise((r) => (resolve = r))} />));

    expect(screen.getByRole("header", { name: "Hồ sơ các con" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Đang tải")).toBeOnTheScreen();
    expect(screen.getByText("Đang tải…")).toBeOnTheScreen();

    await act(async () => resolve(["Minh"]));
    expect(await screen.findByText("Minh")).toBeOnTheScreen();
    expect(screen.queryByText("Đang tải…")).toBeNull();
  });

  it("shows the empty message when there is nothing", async () => {
    await render(wrap(<Probe load={async () => []} />));

    expect(await screen.findByText("Chưa có hồ sơ con nào.")).toBeOnTheScreen();
  });

  it("offers a retry after a connection or server error", async () => {
    const load = jest.fn().mockRejectedValueOnce(new UnknownOutcomeError()).mockResolvedValueOnce(["Minh"]);
    await render(wrap(<Probe load={load} />));

    expect(await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Thử lại" })));

    expect(await screen.findByText("Minh")).toBeOnTheScreen();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it.each([
    [403, "Bạn không còn quyền xem nội dung này."],
    [404, "Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem."],
  ])("explains a %i without offering a pointless retry", async (status, message) => {
    await render(wrap(<Probe load={async () => Promise.reject(problem(status))} />));

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
  });

  it.each([
    [403, "Bạn không còn quyền xem nội dung này."],
    [404, "Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem."],
  ])("INV-06 a refresh answering %i drops the data loaded before (Codex, #295)", async (status, message) => {
    const load = jest.fn().mockResolvedValueOnce(["Minh"]).mockRejectedValueOnce(problem(status));
    await render(wrap(<Probe load={load} />));
    expect(await screen.findByText("Minh")).toBeOnTheScreen();

    await act(async () => lastClient.refetchQueries({ queryKey: ["probe"] }));

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByText("Minh")).toBeNull();
    expect(screen.queryByText("Không cập nhật được. Đang hiển thị dữ liệu đã tải trước đó.")).toBeNull();
  });

  it("a refresh that fails for the connection keeps the data, with the stale warning", async () => {
    const load = jest.fn().mockResolvedValueOnce(["Minh"]).mockRejectedValueOnce(new UnknownOutcomeError());
    await render(wrap(<Probe load={load} />));
    expect(await screen.findByText("Minh")).toBeOnTheScreen();

    await act(async () => lastClient.refetchQueries({ queryKey: ["probe"] }));

    expect(await screen.findByText("Không cập nhật được. Đang hiển thị dữ liệu đã tải trước đó.")).toBeOnTheScreen();
    expect(screen.getByText("Minh")).toBeOnTheScreen();
  });

  it("shows nothing for a 401, which the session handles", async () => {
    await render(wrap(<Probe load={async () => Promise.reject(problem(401))} />));

    await screen.findByRole("header", { name: "Hồ sơ các con" });
    await act(async () => undefined);
    expect(screen.queryByText(/Không tải được/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("hides scrollbars on web via a single stylesheet injection and supports scroll/header options", async () => {
    const originalOs = Platform.OS;
    const g = globalThis as { document?: unknown };
    const prevDoc = g.document;
    const appended: { id?: string; textContent?: string | null }[] = [];
    const mockDoc = {
      head: { appendChild: (el: { id?: string; textContent?: string | null }) => appended.push(el) },
      getElementById: (id: string) => appended.find((el) => el.id === id) ?? null,
      createElement: () => ({ id: "", textContent: "" }),
    };

    try {
      Platform.OS = "web";
      g.document = mockDoc;
      await render(
        wrap(
          <QueryScreen
            title="Hồ sơ"
            scroll
            query={{ isPending: false, isError: false, error: null, data: ["A"], refetch: () => undefined }}
          >
            {(items) => <Text>{items[0]}</Text>}
          </QueryScreen>,
        ),
      );
      expect(appended).toHaveLength(1);
      expect(appended[0].textContent).toContain("scrollbar-width:none");
      expect(screen.getByTestId("query-screen-scroll").props).toMatchObject({
        showsVerticalScrollIndicator: false,
        showsHorizontalScrollIndicator: false,
      });

      await render(
        wrap(
          <QueryScreen
            title="Bị thay"
            header={<View><Text accessibilityRole="header">Tiêu đề riêng</Text></View>}
            query={{ isPending: false, isError: false, error: null, data: ["B"], refetch: () => undefined }}
          >
            {(items) => <Text>{items[0]}</Text>}
          </QueryScreen>,
        ),
      );
      expect(appended).toHaveLength(1);
      expect(screen.getByRole("header", { name: "Tiêu đề riêng" })).toBeOnTheScreen();
    } finally {
      Platform.OS = originalOs;
      if (prevDoc === undefined) delete g.document;
      else g.document = prevDoc;
    }
  });
});

describe("TextField", () => {
  it("writes the error as text next to the field", async () => {
    await render(<TextField label="Tên hiển thị" value="" onChangeText={() => undefined} error="Nhập tên hiển thị." />);

    expect(screen.getByLabelText("Tên hiển thị")).toBeOnTheScreen();
    expect(screen.getByRole("alert")).toHaveTextContent("Lỗi: Nhập tên hiển thị.");
  });

  it("uses light soft border at rest, 1.3dp primary edge while focused and keeps focus handlers (FK-16)", async () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    await render(<TextField label="Email" value="" onChangeText={() => undefined} onFocus={onFocus} onBlur={onBlur} />);
    const input = screen.getByLabelText("Email");

    expect(input).toHaveStyle({ backgroundColor: colors.field, borderColor: colors.rule, borderWidth: 1 });
    await fireEvent(input, "focus");
    expect(input).toHaveStyle({ borderColor: colors.primary, borderWidth: 1.3 });
    await fireEvent(input, "blur");
    expect(input).toHaveStyle({ borderColor: colors.rule, borderWidth: 1 });
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it("keeps the danger edge of an error while focused", async () => {
    await render(<TextField label="Email" value="" onChangeText={() => undefined} error="Email không hợp lệ." />);
    const input = screen.getByLabelText("Email");

    await fireEvent(input, "focus");
    expect(input).toHaveStyle({ borderColor: colors.danger, borderWidth: 1.3 });
  });

  it("supports form, paper, disabled and optional password toggle variants", async () => {
    await render(<TextField label="Chủ đề" variant="form" value="" onChangeText={() => undefined} multiline />);
    expect(screen.getByLabelText("Chủ đề")).toHaveStyle({
      backgroundColor: colors.card,
      borderColor: colors.divider,
      minHeight: 72,
    });

    await render(<TextField label="Lời nhắn" variant="paper" value="" onChangeText={() => undefined} />);
    expect(screen.getByLabelText("Lời nhắn")).toHaveStyle({
      backgroundColor: colors.paperNote,
      borderColor: colors.paperNoteBorder,
    });

    await render(<TextField label="Khóa" value="Chỉ đọc" onChangeText={() => undefined} disabled />);
    const disabledInput = screen.getByLabelText("Khóa");
    expect(disabledInput).toHaveStyle({ backgroundColor: colors.surface, color: colors.textMuted });
    expect(disabledInput.props.editable).toBe(false);
    await fireEvent(disabledInput, "focus");
    expect(disabledInput).toHaveStyle({ borderColor: colors.rule });

    await render(<TextField label="Mật khẩu" value="secret-passphrase" onChangeText={() => undefined} secureTextEntry passwordToggle />);
    expect(screen.getByLabelText("Mật khẩu").props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Hiện mật khẩu" }));
    expect(screen.getByLabelText("Mật khẩu").props.secureTextEntry).toBe(false);
  });
});

describe("Button", () => {
  // v2 Tactile Buttons (Figma 87:248, #278) replace the v1 pressed colors: the button sinks onto its edge.
  it("sinks a pressed primary button onto its 3 px edge and turns primaryPressed, not see-through", async () => {
    const look = (pressed: boolean) => StyleSheet.flatten(buttonStyle("primary", pressed, false));

    expect(look(false)).toMatchObject({ backgroundColor: colors.primary, boxShadow: shadows.tactilePrimary });
    expect(look(true)).toMatchObject({ backgroundColor: colors.primaryPressed, boxShadow: "none", transform: [{ translateY: 3 }] });
    expect(look(true)).not.toHaveProperty("opacity");
  });

  it("draws a secondary button on secondarySurface with text color, sinking 2.5 when pressed", async () => {
    const look = (pressed: boolean) => StyleSheet.flatten(buttonStyle("secondary", pressed, false));

    expect(look(false)).toMatchObject({ backgroundColor: colors.secondarySurface, boxShadow: shadows.tactileSecondary });
    expect(look(true)).toMatchObject({ backgroundColor: colors.secondarySurface, boxShadow: "none", transform: [{ translateY: 2.5 }] });
    expect(look(true)).not.toHaveProperty("opacity");
    await render(<Button title="Xem hồ sơ" variant="secondary" onPress={() => undefined} />);
    expect(screen.getByText("Xem hồ sơ")).toHaveStyle({ color: colors.text });
  });

  it("lets a long label wrap inside the button instead of overflowing", async () => {
    await render(<Button title="Đăng xuất khỏi thiết bị này" onPress={() => undefined} />);
    const label = screen.getByText("Đăng xuất khỏi thiết bị này");

    expect(label).toHaveStyle({ flexShrink: 1, ...typography.bodyStrong });
    expect(label.props.numberOfLines).toBeUndefined();
  });

  it.each(["primary", "secondary"] as const)(
    "draws a disabled %s button as Figma State=Disabled: surface, border, textMuted, not see-through (Đính, #95)",
    async (variant) => {
      expect(StyleSheet.flatten(buttonStyle(variant, false, true))).toMatchObject({
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      });
      expect(StyleSheet.flatten(buttonStyle(variant, false, true))).not.toHaveProperty("opacity");
      expect(StyleSheet.flatten(buttonStyle(variant, false, true))).not.toHaveProperty("boxShadow");
      await render(<Button title="Lưu" variant={variant} onPress={() => undefined} disabled />);
      expect(screen.getByText("Lưu")).toHaveStyle({ color: colors.textMuted });
    },
  );

  it("ignores presses while disabled", async () => {
    const onPress = jest.fn();
    await render(<Button title="Lưu" onPress={onPress} disabled />);

    await fireEvent.press(screen.getByRole("button", { name: "Lưu" }));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled();
  });

  it("ignores presses while busy", async () => {
    const onPress = jest.fn();
    await render(<Button title="Lưu" onPress={onPress} busy />);

    await fireEvent.press(screen.getByRole("button", { name: "Lưu" }));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled();
  });
});

describe("CommandStatus", () => {
  const command = (state: "idle" | "sending" | "confirmed" | "failed" | "unknown", error: ApiError | null = null) => ({
    state,
    error,
    retry: jest.fn(),
  });

  it("shows nothing before the first send", async () => {
    await render(<CommandStatus command={command("idle")} confirmedMessage="Đã lưu." />);
    expect(screen.toJSON()).toBeNull();
  });

  it.each([
    ["sending", "Đang gửi…"],
    ["confirmed", "Đã lưu."],
  ] as const)("says %s in words", async (state, text) => {
    await render(<CommandStatus command={command(state)} confirmedMessage="Đã lưu." />);
    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it("shows the server's message for a failure, or points at the fields", async () => {
    await render(<CommandStatus command={command("failed", problem(409, "Lịch vừa bị trùng."))} confirmedMessage="Đã lưu." />);
    expect(screen.getByText("Lịch vừa bị trùng.")).toBeOnTheScreen();

    const withFields = new ApiError({ ...problem(422).problem, fields: [{ path: "displayName", message: "Nhập tên." }] });
    await render(<CommandStatus command={command("failed", withFields)} confirmedMessage="Đã lưu." />);
    expect(screen.getByText("Vui lòng sửa các ô được đánh dấu rồi gửi lại.")).toBeOnTheScreen();
  });

  it("offers a safe retry for an unknown outcome", async () => {
    const unknown = command("unknown");
    await render(<CommandStatus command={unknown} confirmedMessage="Đã lưu." />);

    expect(screen.getByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Thử lại" }));
    expect(unknown.retry).toHaveBeenCalledTimes(1);
  });
});

describe("TopAppBar", () => {
  it("names the screen as a header and goes back from a labelled button", async () => {
    const onBack = jest.fn();
    await render(<TopAppBar title="Hồ sơ các con" onBack={onBack} />);

    expect(screen.getByRole("header", { name: "Hồ sơ các con" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Quay lại" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("has no back button when the screen cannot go back", async () => {
    await render(<TopAppBar title="Trang chủ" />);
    expect(screen.queryByRole("button", { name: "Quay lại" })).toBeNull();
  });

  it("uses appBarTitle on one line below a back button and title on a top-level screen (v2, FK-16)", async () => {
    await render(
      <TopAppBar
        title="Xác nhận tham gia buổi học rất dài không được vỡ dòng"
        subtitle="Buổi 4 · Thứ 5"
        right={<StatusLabel label="Chờ phụ huynh" tone="info" icon="schedule" />}
        onBack={() => undefined}
      />,
    );
    const header = screen.getByRole("header", { name: "Xác nhận tham gia buổi học rất dài không được vỡ dòng" });
    expect(header).toHaveStyle(typography.appBarTitle);
    expect(header).toHaveProp("numberOfLines", 1);
    expect(header).toHaveProp("ellipsizeMode", "tail");
    expect(StyleSheet.flatten(header.parent?.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
    const back = StyleSheet.flatten(screen.getByRole("button", { name: "Quay lại" }).props.style);
    expect(back).toMatchObject({ minWidth: 48, minHeight: 48 });

    await render(<TopAppBar title="Trang chủ" tone="hero" />);
    const topHeader = screen.getByRole("header", { name: "Trang chủ" });
    expect(topHeader).toHaveStyle(typography.title);
    expect(StyleSheet.flatten(topHeader.parent?.parent?.props.style)).toMatchObject({ backgroundColor: colors.brandBar });
  });
});

describe("StickyActionBar", () => {
  it("shows its actions", async () => {
    const onPress = jest.fn();
    await render(wrap(<StickyActionBar><Button title="Lưu hồ sơ" onPress={onPress} /></StickyActionBar>));

    await fireEvent.press(screen.getByRole("button", { name: "Lưu hồ sơ" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is set apart by the divider line, not a shadow", async () => {
    await render(wrap(<StickyActionBar><Text>Hành động</Text></StickyActionBar>));

    let bar = screen.getByText("Hành động").parent;
    while (bar && !StyleSheet.flatten(bar.props.style)?.borderTopWidth) bar = bar.parent;
    expect(StyleSheet.flatten(bar?.props.style)).toMatchObject({ borderTopColor: colors.divider });
  });
});

describe("Notice", () => {
  const cardOf = (message: string) => {
    let node = screen.getByText(message).parent;
    while (node && !StyleSheet.flatten(node.props.style)?.boxShadow) node = node.parent;
    return StyleSheet.flatten(node?.props.style);
  };

  it.each([
    ["info", "Thông tin", "icon-info"],
    ["success", "Đã xong", "icon-check_circle"],
    ["warning", "Lưu ý", "icon-warning"],
    ["danger", "Lỗi", "icon-error"],
  ] as const)("says the %s tone with an icon named %s, not a label line above the text", async (tone, word, icon) => {
    await render(<Notice tone={tone} message="Không tải được dữ liệu." />);

    expect(screen.getByRole("image", { name: word })).toBeOnTheScreen();
    expect(screen.getByTestId(icon)).toBeOnTheScreen();
    expect(screen.queryByText(word)).toBeNull();
    expect(screen.getByText("Không tải được dữ liệu.")).toBeOnTheScreen();
  });

  it("draws a v2 paper stripe card with 5dp left edge, soft tint, paper shadow and radius lg (FK-16)", async () => {
    await render(<Notice tone="warning" title="Tổng thời gian" message="Không cập nhật được." />);

    const card = cardOf("Không cập nhật được.");
    expect(card).toMatchObject({
      backgroundColor: colors.card,
      borderColor: colors.accentBorder,
      borderRadius: radius.lg,
      boxShadow: shadows.paper,
    });
    const stripe = StyleSheet.flatten(screen.getByTestId("notice-stripe-warning", { includeHiddenElements: true }).props.style);
    expect(stripe).toMatchObject({ width: 5, backgroundColor: colors.accent });
  });

  it("supports warn alias, body prop and compact inline variant", async () => {
    await render(<Notice tone="warn" variant="inline" body="Đề nghị chưa giữ chỗ trước." />);
    expect(screen.toJSON()).toMatchObject({ props: { accessibilityRole: "alert", accessibilityLiveRegion: "polite" } });
    expect(screen.getByText("Đề nghị chưa giữ chỗ trước.")).toBeOnTheScreen();
    expect(screen.getByTestId("notice-inline-dot", { includeHiddenElements: true })).toBeTruthy();

    await render(<Notice tone="info" variant="inline" body="Bảo mật OP-25." />);
    expect(screen.getByText("Bảo mật OP-25.")).toBeOnTheScreen();
  });

  it("announces errors and warnings as alerts and keeps the action at its own width", async () => {
    const onPress = jest.fn();
    await render(<Notice tone="danger" message="Không tải được dữ liệu." action={<Button variant="secondary" title="Thử lại" onPress={onPress} />} />);

    // The box is not focusable itself; its role and live region make the reader announce it.
    expect(screen.toJSON()).toMatchObject({ props: { accessibilityRole: "alert", accessibilityLiveRegion: "polite" } });
    const action = screen.getByRole("button", { name: "Thử lại" }).parent;
    let wrapper = action;
    while (wrapper && StyleSheet.flatten(wrapper.props.style)?.alignSelf !== "flex-start") wrapper = wrapper.parent;
    expect(wrapper).not.toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Thử lại" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("does not announce an info notice as an alert", async () => {
    await render(<Notice tone="info" message="Tạo hồ sơ cho con trước." />);
    expect(screen.toJSON()).not.toMatchObject({ props: { accessibilityRole: "alert" } });
  });
});

describe("NavigationBar", () => {
  const TABS: NavigationTab[] = [
    { key: "home", label: "Tổng quan", icon: "home_fill" },
    { key: "search", label: "Tìm gia sư", icon: "search" },
    { key: "classes", label: "Lớp học", icon: "event" },
    { key: "notifications", label: "Thông báo", icon: "notifications_fill", unread: 2 },
    { key: "account", label: "Tài khoản", icon: "person_fill" },
  ];

  it("marks the selected tab and reports the tab that is pressed", async () => {
    const onSelect = jest.fn();
    await render(wrap(<NavigationBar tabs={TABS} selectedKey="home" onSelect={onSelect} />));

    expect(screen.getByRole("tab", { name: "Tổng quan" })).toBeSelected();
    expect(screen.getByRole("tab", { name: "Tìm gia sư" })).not.toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "Lớp học" }));
    expect(onSelect).toHaveBeenCalledWith("classes");
  });

  it("shows the unread dot and reads the full unread count in the accessible name; over 99 is 99+ (PH01)", async () => {
    const many = TABS.map((tab) => (tab.key === "notifications" ? { ...tab, unread: 120 } : tab));
    await render(wrap(<NavigationBar tabs={many} selectedKey="home" onSelect={() => undefined} />));

    expect(screen.getByRole("tab", { name: "Thông báo, 99+ thông báo chưa đọc" })).toBeOnTheScreen();
    expect(screen.getByTestId("tab-unread-notifications", { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows no unread dot when nothing is unread", async () => {
    const none = TABS.map((tab) => ({ ...tab, unread: 0 }));
    await render(wrap(<NavigationBar tabs={none} selectedKey="home" onSelect={() => undefined} />));

    expect(screen.getByRole("tab", { name: "Thông báo" })).toBeOnTheScreen();
    expect(screen.queryByTestId("tab-unread-notifications", { includeHiddenElements: true })).toBeNull();
  });

  it("limits the tab labels to 1.3x text on one line while keeping the full unread count accessible (OP-22)", async () => {
    await render(wrap(<NavigationBar tabs={TABS} selectedKey="home" onSelect={() => undefined} />));

    for (const tab of TABS) {
      const label = screen.getByText(tab.label);
      expect(label).toHaveProp("maxFontSizeMultiplier", 1.3);
      expect(label).toHaveProp("numberOfLines", 1);
    }
    expect(screen.getByRole("tab", { name: "Thông báo, 2 thông báo chưa đọc" })).toBeOnTheScreen();
  });

  // v2 FloatingPaperDock (Figma 87:222, FK-16): maxWidth 336, radius 24, cardBorder, float shadow, 7dp accent unread dot.
  it("draws the v2 FloatingPaperDock with cardBorder, float shadow, 10dp bottom wrap and accent unread dot", async () => {
    await render(wrap(<NavigationBar tabs={TABS} selectedKey="home" onSelect={() => undefined} />));

    const dot = StyleSheet.flatten(screen.getByTestId("tab-unread-notifications", { includeHiddenElements: true }).props.style);
    expect(dot).toMatchObject({ backgroundColor: colors.accent, width: 7, height: 7, borderRadius: radius.full });
    const dock = screen.getByRole("tab", { name: "Tổng quan" }).parent;
    expect(StyleSheet.flatten(dock?.props.style)).toMatchObject({
      maxWidth: 336,
      borderRadius: radius.dock,
      borderColor: colors.cardBorder,
      backgroundColor: colors.card,
      boxShadow: shadows.float,
    });
    expect(StyleSheet.flatten(dock?.parent?.props.style)).toMatchObject({ paddingBottom: 10 });
  });

  it("marks the selected side tab with an accentSoft pill and draws the raised center Lớp học button", async () => {
    await render(wrap(<NavigationBar tabs={TABS} selectedKey="search" onSelect={() => undefined} />));

    const selectedTab = screen.getByRole("tab", { name: "Tìm gia sư" });
    expect(StyleSheet.flatten(selectedTab.props.style)).toMatchObject({ backgroundColor: colors.accentSoft, borderRadius: 14 });
    expect(screen.getByText("Tìm gia sư")).toHaveStyle({ fontFamily: fonts.bold, color: colors.primary });
    expect(screen.getByText("Tổng quan")).toHaveStyle({ color: colors.textMuted });

    const idleCenter = StyleSheet.flatten(screen.getByTestId("nav-center-classes", { includeHiddenElements: true }).props.style);
    expect(idleCenter).toMatchObject({ backgroundColor: colors.secondarySurface, boxShadow: shadows.tactileSecondary, width: 44, height: 44 });
    expect(screen.getByText("Lớp học")).toHaveStyle({ fontFamily: fonts.semiBold, color: colors.secondaryText });

    await render(wrap(<NavigationBar tabs={TABS} selectedKey="classes" onSelect={() => undefined} />));
    const activeCenter = StyleSheet.flatten(screen.getByTestId("nav-center-classes", { includeHiddenElements: true }).props.style);
    expect(activeCenter).toMatchObject({ backgroundColor: colors.primary, boxShadow: shadows.tactilePrimary });
    expect(screen.getByText("Lớp học")).toHaveStyle({ fontFamily: fonts.bold, color: colors.primary });
  });

  it("supports parent and tutor 5-tab role variants directly (FK-16)", async () => {
    const onNavigate = jest.fn();
    await render(wrap(<NavigationBar role="tutor" active="home" unread={{ inbox: 3 }} onNavigate={onNavigate} />));

    expect(screen.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel)).toEqual([
      "Tổng quan",
      "Đề nghị",
      "Lớp học",
      "Thông báo, 3 thông báo chưa đọc",
      "Tài khoản",
    ]);
    await fireEvent.press(screen.getByRole("tab", { name: "Lớp học" }));
    expect(onNavigate).toHaveBeenCalledWith("classes");
  });

});

describe("StatusLabel", () => {
  it("says the state in text on the tone's light surface; the icon is hidden from screen readers (03)", async () => {
    await render(<StatusLabel label="Đang chờ xác minh" tone="info" icon="schedule" />);

    const text = screen.getByText("Đang chờ xác minh");
    expect(text).toHaveStyle({ color: colors.info });
    expect(StyleSheet.flatten(text.parent?.props.style)).toMatchObject({ backgroundColor: colors.infoSurface });
    expect(screen.queryByRole("image")).toBeNull();
  });
});

describe("TimeChip", () => {
  it("removes a slot only from its × button, a 48 point target named by day and time (#70 Q3)", async () => {
    const onRemove = jest.fn();
    await act(async () => render(<TimeChip label="18:00–19:30" variant="effective" day="Thứ 2" onRemove={onRemove} />));

    expect(screen.getByLabelText("18:00–19:30, đang hiệu lực")).toBeTruthy();
    const remove = screen.getByRole("button", { name: "Bỏ khung Thứ 2 18:00–19:30" });
    expect(StyleSheet.flatten(remove.props.style)).toMatchObject({ minWidth: 48, minHeight: 48 });
    await act(async () => fireEvent.press(screen.getByLabelText("18:00–19:30, đang hiệu lực")));
    expect(onRemove).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(remove));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("gives a booked session no × even with a handler (UC07)", async () => {
    await act(async () => render(<TimeChip label="18:00–19:30" variant="booked" day="Thứ 2" onRemove={jest.fn()} />));

    expect(screen.getByLabelText("18:00–19:30, đã có buổi, không sửa ở đây")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("CycleStrip (v2 CycleStampBoard 87:165, #278)", () => {
  /** The stamp drawn around a session number: the nearest View above its text. */
  const stampOf = (number: string) => {
    let node = screen.getByText(number, { includeHiddenElements: true }).parent;
    while (node && node.type !== "View") node = node.parent;
    return node;
  };

  it("numbers the needed sessions across the weeks on dashed accent rings", async () => {
    await render(<CycleStrip heading="8 buổi trong 28 ngày" caption="Giờ học đến cùng đề nghị." perWeek={2} />);

    expect(screen.getByLabelText("Tuần 4, 2 buổi")).toBeOnTheScreen();
    expect(screen.getByText("8", { includeHiddenElements: true })).toHaveStyle({ color: colors.primary });
    expect(stampOf("8")).toHaveStyle({ borderStyle: "dashed", borderColor: colors.accent });
  });

  it("keeps the shapes of set, past and cancelled sessions and strikes a cancelled number", async () => {
    await render(<CycleStrip heading="Lớp Toán 8" caption="" marks={[["past", "cancelled"], ["scheduled"], [], []]} />);

    expect(screen.getByLabelText("Tuần 1, 2 buổi, 1 đã qua, 1 đã hủy")).toBeOnTheScreen();
    expect(screen.getByText("2", { includeHiddenElements: true })).toHaveStyle({ textDecorationLine: "line-through" });
    expect(stampOf("3")).toHaveStyle({ backgroundColor: colors.primary });
  });
});

describe("SessionCard (v2 SessionTicketCard 87:18, #278)", () => {
  const DATE = { weekday: "T5", day: "19", month: "Th11" };

  it("draws a set session with a primary calendar band, readable as one button", async () => {
    await render(<SessionCard variant="scheduled" date={DATE} time="18:00–19:30" detail="Buổi 1 trên 8" onPress={() => undefined} />);

    expect(screen.getByRole("button", { name: "T5 19 Th11, 18:00–19:30. Buổi 1 trên 8. Đã chốt" })).toBeOnTheScreen();
    expect(screen.getByText("T5", { includeHiddenElements: true })).toHaveStyle({ backgroundColor: colors.primary, color: colors.onPrimary });
  });

  it("gives a cancelled session a plain band and a struck time, not colour alone", async () => {
    await render(<SessionCard variant="cancelled" date={DATE} time="18:00–19:30" detail="Buổi 1 trên 8" />);

    expect(screen.getByText("T5", { includeHiddenElements: true })).toHaveStyle({ backgroundColor: colors.divider, color: colors.text });
    expect(screen.getByText("18:00–19:30", { includeHiddenElements: true })).toHaveStyle({ textDecorationLine: "line-through" });
    expect(screen.getByText("Đã hủy", { includeHiddenElements: true })).toBeTruthy();
  });
});

describe("v2 paper pieces of the account screens (#278)", () => {
  it("draws a link as a 48 point button in primary, keeping the approved words", async () => {
    const onPress = jest.fn();
    await render(<LinkButton title="Quên mật khẩu?" align="end" onPress={onPress} />);
    const link = screen.getByRole("button", { name: "Quên mật khẩu?" });

    expect(StyleSheet.flatten(link.props.style)).toMatchObject({ minHeight: 48, minWidth: 48, alignSelf: "flex-end" });
    expect(screen.getByText("Quên mật khẩu?")).toHaveStyle({ color: colors.primary });
    await fireEvent.press(link);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("reads a section heading in sentence case and hides its number from screen readers", async () => {
    await render(<SectionHeader index="01" title="Thiết bị đang đăng nhập" meta="1 học sinh" />);

    expect(screen.getByRole("header", { name: "Thiết bị đang đăng nhập" })).toBeOnTheScreen();
    expect(screen.queryByText("01")).toBeNull();
    expect(screen.getByText("01", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("1 học sinh")).toBeOnTheScreen();
  });

  it("puts content on a white paper card and the brand name beside its mark", async () => {
    await render(
      <PaperCard>
        <BrandMark />
      </PaperCard>,
    );

    expect(screen.getByText("TutorBridge")).toBeOnTheScreen();
    let card = screen.getByText("TutorBridge").parent;
    while (card && !StyleSheet.flatten(card.props.style)?.boxShadow) card = card.parent;
    expect(StyleSheet.flatten(card?.props.style)).toMatchObject({ backgroundColor: colors.card, boxShadow: shadows.paper });
  });
});

describe("TimeChip (v2 GS04 90:580, #278)", () => {
  /** The chip around a slot: the nearest ancestor with a border. */
  const chipOf = (label: string) => {
    let node = screen.getByLabelText(label).parent;
    while (node && StyleSheet.flatten(node.props.style)?.borderWidth === undefined) node = node.parent;
    return StyleSheet.flatten(node?.props.style);
  };

  it("draws a slot in effect as a green pill, a draft dashed and a booked one filled, each with its words", async () => {
    await render(
      <>
        <TimeChip label="18:00–19:30" day="Thứ 2" variant="effective" />
        <TimeChip label="19:30–21:00" day="Thứ 2" variant="draft" />
        <TimeChip label="08:00–09:30" day="Thứ 7" variant="booked" />
      </>,
    );

    expect(chipOf("18:00–19:30, đang hiệu lực")).toMatchObject({ backgroundColor: colors.successSurface, borderColor: colors.success, borderRadius: radius.full });
    expect(chipOf("19:30–21:00, nháp, chưa xác nhận")).toMatchObject({ borderStyle: "dashed" });
    expect(chipOf("08:00–09:30, đã có buổi, không sửa ở đây")).toMatchObject({ backgroundColor: colors.primary });
  });
});

describe("SegmentTabs and Checkbox (GS06, GS07)", () => {
  it("marks the selected segment tab and calls onSelect", async () => {
    const onSelect = jest.fn();
    await render(
      <SegmentTabs
        tabs={[
          { key: "overview", label: "Tổng quan lớp" },
          { key: "materials", label: "Học liệu" },
        ]}
        selectedKey="materials"
        onSelect={onSelect}
      />,
    );

    expect(screen.getByRole("tab", { name: "Học liệu" })).toBeSelected();
    expect(screen.getByRole("tab", { name: "Tổng quan lớp" })).not.toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "Tổng quan lớp" }));
    expect(onSelect).toHaveBeenCalledWith("overview");
  });

  it("toggles Checkbox and reports disabled or error states", async () => {
    const onToggle = jest.fn();
    await render(<Checkbox label="Tôi xác nhận" checked={false} onToggle={onToggle} />);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Tôi xác nhận" }));
    expect(onToggle).toHaveBeenCalledTimes(1);

    const disabledToggle = jest.fn();
    await render(<Checkbox label="Đã cấp" checked disabled onToggle={disabledToggle} error="Thiếu xác nhận" />);
    const box = screen.getByRole("checkbox", { name: "Đã cấp" });
    expect(box).toBeDisabled();
    await fireEvent.press(box);
    expect(disabledToggle).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Lỗi: Thiếu xác nhận");
  });

  it("renders optional subtitle and right badge on TopAppBar and title on Notice", async () => {
    await render(
      <>
        <TopAppBar title="Đề cương" subtitle="PDF · Bản 1 · 9 đoạn" right={<StatusLabel label="Sẵn sàng" tone="success" icon="check_circle" />} onBack={() => undefined} />
        <Notice tone="warning" title="3 trang gần như không có chữ" message="Trang 3, 7 và 9 có thể là ảnh scan." />
      </>,
    );

    expect(screen.getByText("PDF · Bản 1 · 9 đoạn")).toBeOnTheScreen();
    expect(screen.getByText("Sẵn sàng")).toBeOnTheScreen();
    expect(screen.getByText("3 trang gần như không có chữ")).toBeOnTheScreen();
    expect(screen.getByText("Trang 3, 7 và 9 có thể là ảnh scan.")).toBeOnTheScreen();
  });
});

describe("WashiNoteCard (#4, CL05)", () => {
  it("renders title, ruled note sections, and signature without clipping text at 200%", async () => {
    await render(
      <WashiNoteCard
        title="Nhật ký chuyên môn"
        sections={[
          { label: "Nội dung đã dạy", value: "Ôn tập hằng đẳng thức đáng nhớ." },
          { label: "Nhận xét chuyên môn", value: "Con tính nhẩm nhanh và trình bày rõ." },
        ]}
        signature="Gia sư · Công bố 20:15 18/11"
      />,
    );

    expect(screen.getByRole("header", { name: "Nhật ký chuyên môn" })).toBeOnTheScreen();
    expect(screen.getByText("Nội dung đã dạy")).toBeOnTheScreen();
    expect(screen.getByText("Ôn tập hằng đẳng thức đáng nhớ.")).toBeOnTheScreen();
    const feedback = screen.getByText("Con tính nhẩm nhanh và trình bày rõ.");
    expect(feedback).toBeOnTheScreen();
    expect(feedback.props.numberOfLines).toBeUndefined();
    expect(screen.getByText("Gia sư · Công bố 20:15 18/11")).toBeOnTheScreen();
  });

  it("renders emptyMessage when no sections have text", async () => {
    await render(
      <WashiNoteCard
        sections={[]}
        emptyMessage="Gia sư chưa ghi thêm nội dung cho buổi học này."
      />,
    );
    expect(screen.getByText("Gia sư chưa ghi thêm nội dung cho buổi học này.")).toBeOnTheScreen();
  });
});

describe("Icon and BrandMark platform accessibility", () => {
  const originalOs = Platform.OS;

  afterEach(() => {
    Platform.OS = originalOs;
  });

  const findBrandSvg = () => {
    const tree = screen.toJSON() as { children?: ({ type: string; props?: Record<string, unknown> } | string)[] } | null;
    return tree?.children?.find(
      (child): child is { type: string; props?: Record<string, unknown> } =>
        typeof child !== "string" && child.type.startsWith("RNSVGSvgView"),
    );
  };

  it("keeps native Android and iOS accessibility props on BrandMark and Icon", async () => {
    for (const os of ["android", "ios"] as const) {
      Platform.OS = os;

      await render(<BrandMark />);
      const brandSvg = findBrandSvg();
      expect(brandSvg?.props).toMatchObject({
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: "no-hide-descendants",
      });
      expect(brandSvg?.props).not.toHaveProperty("aria-hidden");

      await render(<Icon name="info" />);
      const hiddenIcon = screen.getByTestId("icon-info", { includeHiddenElements: true });
      expect(hiddenIcon.props).toMatchObject({
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: "no-hide-descendants",
      });
      expect(hiddenIcon.props.accessibilityRole).toBeUndefined();
      expect(hiddenIcon.props.accessibilityLabel).toBeUndefined();

      await render(<Icon name="info" label="Thông tin" />);
      const labelledIcon = screen.getByRole("image", { name: "Thông tin" });
      expect(labelledIcon.props).toMatchObject({
        accessible: true,
        accessibilityRole: "image",
        accessibilityLabel: "Thông tin",
        importantForAccessibility: "yes",
        accessibilityElementsHidden: false,
      });
    }
  });

  it("omits native-only accessibility props on web and maps decorative vs labelled SVGs to ARIA", async () => {
    Platform.OS = "web";

    await render(<BrandMark />);
    const brandSvg = findBrandSvg();
    expect(brandSvg?.props).toMatchObject({ "aria-hidden": true });
    expect(brandSvg?.props).not.toHaveProperty("accessible");
    expect(brandSvg?.props).not.toHaveProperty("accessibilityElementsHidden");
    expect(brandSvg?.props).not.toHaveProperty("importantForAccessibility");

    await render(<Icon name="info" />);
    const hiddenIcon = screen.getByTestId("icon-info", { includeHiddenElements: true });
    expect(hiddenIcon.props).toMatchObject({ "aria-hidden": true });
    expect(hiddenIcon.props.accessible).toBeUndefined();
    expect(hiddenIcon.props.accessibilityElementsHidden).toBeUndefined();
    expect(hiddenIcon.props.importantForAccessibility).toBeUndefined();

    await render(<Icon name="info" label="Thông tin" />);
    const labelledIcon = screen.getByTestId("icon-info");
    expect(labelledIcon.props).toMatchObject({
      accessibilityRole: "image",
      accessibilityLabel: "Thông tin",
    });
    expect(labelledIcon.props.accessible).toBeUndefined();
    expect(labelledIcon.props.accessibilityElementsHidden).toBeUndefined();
    expect(labelledIcon.props.importantForAccessibility).toBeUndefined();
    expect(labelledIcon.props["aria-hidden"]).toBeUndefined();
  });
});
