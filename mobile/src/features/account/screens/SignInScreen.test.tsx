import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { Text } from "react-native";
import { useSession } from "@/shared/session/SessionProvider";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { storedSession } from "@/shared/test/session";
import { SignInScreen } from "./SignInScreen";

const PASSWORD = "mat khau rat bi mat 2026";
const CREDENTIAL = {
  sessionId: "0b6f3a52-6c1e-4c7e-9a39-1b2f0d6c9a10",
  accessToken: "opaque-token-value-for-tests-only",
  role: "PARENT",
  idleExpiresAt: "2030-11-06T10:00:00Z",
  absoluteExpiresAt: "2030-11-12T10:00:00Z",
};

function SessionStatus() {
  const session = useSession();
  return <Text>{session.status === "signedIn" ? `signed in as ${session.session.role}` : "signed out"}</Text>;
}

async function signIn(onResendVerification = jest.fn()) {
  await renderScreen(
    <>
      <SignInScreen onGoToRegister={jest.fn()} onForgotPassword={jest.fn()} onResendVerification={onResendVerification} />
      <SessionStatus />
    </>,
  );
  await fireEvent.changeText(screen.getByLabelText("Email đăng nhập"), "phu.huynh@example.test");
  await fireEvent.changeText(screen.getByLabelText("Mật khẩu"), PASSWORD);
  await act(async () => fireEvent.press(screen.getByRole("button", { name: "Đăng nhập" })));
  return onResendVerification;
}

describe("AUTH03 SignInScreen", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("keeps the session in the secure store, never the password", async () => {
    server = mockApi({ "POST /auth/login": () => json(200, CREDENTIAL) });

    await signIn();

    expect(await screen.findByText("signed in as PARENT")).toBeOnTheScreen();
    expect(await server.requests[0].json()).toEqual({ email: "phu.huynh@example.test", password: PASSWORD });
    const stored = storedSession();
    expect(JSON.parse(stored ?? "null")).toEqual(CREDENTIAL);
    expect(stored).not.toContain(PASSWORD);
    expect(server.unexpected).toEqual([]);
  });

  it("checks the form before sending anything", async () => {
    server = mockApi({});
    await renderScreen(<SignInScreen onGoToRegister={jest.fn()} onForgotPassword={jest.fn()} onResendVerification={jest.fn()} />);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Đăng nhập" })));

    expect(await screen.findByText("Lỗi: Vui lòng nhập email.")).toBeOnTheScreen();
    expect(screen.getByText("Lỗi: Vui lòng nhập mật khẩu.")).toBeOnTheScreen();
    expect(server.requests).toHaveLength(0);
  });

  it("gives the same message for a wrong password or an unknown email", async () => {
    server = mockApi({
      "POST /auth/login": () => problem(401, "AUTHENTICATION_FAILED", "Không có tài khoản với email này"),
    });

    await signIn();

    expect(await screen.findByText("Email hoặc mật khẩu chưa đúng.")).toBeOnTheScreen();
    expect(screen.queryByText(/Không có tài khoản/)).toBeNull();
    expect(screen.getByText("signed out")).toBeOnTheScreen();
    expect(screen.getByLabelText("Email đăng nhập")).toHaveDisplayValue("phu.huynh@example.test");
    expect(storedSession()).toBeUndefined();
  });

  it("UC01_an_unverified_account_is_sent_to_ask_for_a_new_verification_link", async () => {
    server = mockApi({
      "POST /auth/login": () =>
        problem(403, "ACCOUNT_UNVERIFIED", "Email chưa được xác minh. Mở liên kết trong email, hoặc gửi lại liên kết."),
    });

    const onResendVerification = await signIn();

    // AUTH03: the button sits inside the notice that says why.
    const message = await screen.findByText("Email chưa được xác minh. Mở liên kết trong email, hoặc gửi lại liên kết.");
    let notice = message.parent;
    while (notice && notice.type !== "View") notice = notice.parent;
    expect(within(notice!).getByRole("button", { name: "Gửi lại liên kết" })).toBeOnTheScreen();
    expect(screen.getByText("signed out")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Gửi lại liên kết" })));
    expect(onResendVerification).toHaveBeenCalledTimes(1);
  });

  it("offers a new verification link only for an unverified account", async () => {
    server = mockApi({
      "POST /auth/login": () => problem(403, "ACCOUNT_LOCKED", "Tài khoản đang bị khóa."),
    });

    await signIn();

    expect(await screen.findByText("Tài khoản đang bị khóa.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Gửi lại liên kết" })).toBeNull();
  });

  it("UC01_shows_the_delay_after_repeated_failures", async () => {
    server = mockApi({
      "POST /auth/login": () => problem(429, "LOGIN_DELAYED", "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút."),
    });

    await signIn();

    expect(await screen.findByText("Bạn đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút.")).toBeOnTheScreen();
    expect(storedSession()).toBeUndefined();
  });

  it("TB8_Q14_an_admin_gets_the_wrong_credentials_message_and_no_session", async () => {
    server = mockApi({
      "POST /auth/login": () => problem(401, "AUTHENTICATION_FAILED", "Email hoặc mật khẩu chưa đúng."),
    });

    await signIn();

    expect(await screen.findByText("Email hoặc mật khẩu chưa đúng.")).toBeOnTheScreen();
    expect(screen.queryByText(/quản trị/)).toBeNull();
    expect(screen.getByText("signed out")).toBeOnTheScreen();
    expect(storedSession()).toBeUndefined();
  });

  it("keeps nothing and reveals no admin role when the answer has no mobile token", async () => {
    server = mockApi({
      "POST /auth/login": () =>
        json(200, { mfaRequired: true, challengeToken: "challenge-token-for-tests", expiresAt: "2030-11-05T10:05:00Z" }),
    });

    await signIn();

    expect(await screen.findByText("Email hoặc mật khẩu chưa đúng.")).toBeOnTheScreen();
    expect(screen.queryByText(/quản trị/)).toBeNull();
    expect(screen.getByText("signed out")).toBeOnTheScreen();
    expect(storedSession()).toBeUndefined();
  });

  it("says nothing about an earlier session on a first visit", async () => {
    server = mockApi({});
    await renderScreen(<SignInScreen onGoToRegister={jest.fn()} onForgotPassword={jest.fn()} onResendVerification={jest.fn()} />);

    expect(screen.queryByText("Phiên đăng nhập đã hết. Vui lòng đăng nhập lại. Bản nháp đã lưu vẫn còn.")).toBeNull();
    expect(screen.queryByText("Bạn đã đăng xuất.")).toBeNull();
  });

  it("reports an unknown outcome when the network fails, then signs in on retry", async () => {
    let attempts = 0;
    server = mockApi({
      "POST /auth/login": () => {
        attempts += 1;
        if (attempts === 1) throw new TypeError("Network request failed");
        return json(200, CREDENTIAL);
      },
    });

    await signIn();
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Đăng nhập" })));

    expect(await screen.findByText("signed in as PARENT")).toBeOnTheScreen();
    await waitFor(() => expect(attempts).toBe(2));
  });

  it("AC_UC01_04_password_and_token_never_reach_the_console", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      jest.spyOn(console, level).mockImplementation(() => undefined),
    );
    let attempts = 0;
    server = mockApi({
      "POST /auth/login": () => {
        attempts += 1;
        if (attempts === 1) throw new TypeError("Network request failed");
        return json(200, CREDENTIAL);
      },
    });

    await signIn();
    await screen.findByText(/Chưa rõ kết quả/);
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Đăng nhập" })));
    await screen.findByText("signed in as PARENT");

    const printed = spies
      .flatMap((spy) => spy.mock.calls)
      .map((args) => args.map(String).join(" "))
      .join("\n");
    spies.forEach((spy) => spy.mockRestore());
    expect(printed).not.toContain(PASSWORD);
    expect(printed).not.toContain(CREDENTIAL.accessToken);
  });
});
