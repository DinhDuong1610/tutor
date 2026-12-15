import { render, screen } from "@testing-library/react-native";
import { AiDraftNotice } from "./AiDraftNotice";

describe("INV-44 AI draft review reminder", () => {
  it.each(["AI", "MIXED"] as const)("keeps the review reminder for %s origin", async (origin) => {
    await render(<AiDraftNotice origin={origin} />);
    expect(screen.getByText("Do AI tạo nháp, cần rà soát và đối chiếu nguồn")).toBeOnTheScreen();
  });

  it("does not label a manual draft as AI generated", async () => {
    await render(<AiDraftNotice origin="MANUAL" />);
    expect(screen.queryByText("Do AI tạo nháp, cần rà soát và đối chiếu nguồn")).toBeNull();
  });
});
