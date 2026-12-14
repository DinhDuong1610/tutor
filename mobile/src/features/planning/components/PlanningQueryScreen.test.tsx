import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ApiError } from "@/shared/api/errors";
import { PlanningQueryScreen } from "./PlanningQueryScreen";

it.each(["SOURCE_REVOKED", "PLAN_NOT_READABLE"])(
  "GS09/10 maps 409 %s to a business state and hides stale data",
  async (code) => {
    const retry = jest.fn();
    const error = new ApiError({
      status: 409,
      code,
      title: "Conflict",
      detail: "Internal detail must not leak",
      type: "urn:problem",
      traceId: "test",
    });
    await render(
      <PlanningQueryScreen
        title="Bản soạn"
        query={{
          data: "stale content",
          isError: true,
          isPending: false,
          error,
          refetch: retry,
        }}
      >
        {(data) => <>{data}</>}
      </PlanningQueryScreen>,
    );
    expect(screen.getByText("Chưa thể mở bản soạn")).toBeOnTheScreen();
    expect(screen.queryByText("stale content")).toBeNull();
    expect(screen.queryByText(/Kiểm tra kết nối|Internal detail/)).toBeNull();
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Tải lại" })),
    );
    expect(retry).toHaveBeenCalledTimes(1);
  },
);
