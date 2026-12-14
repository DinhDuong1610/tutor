// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { CopyReference } from "./copy-reference";

afterEach(cleanup);

it("AD10 copies the full reference while displaying eight characters on one line", async () => {
  const user = userEvent.setup();
  const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const value = "12345678-1234-1234-1234-123456789abc";
  render(<CopyReference value={value} label="mã đối tượng" />);
  expect(screen.getByTitle(value).textContent).toBe("12345678…");
  expect(screen.getByTitle(value).className).toContain("whitespace-nowrap");
  await user.click(screen.getByRole("button", { name: `Sao chép mã đối tượng ${value}` }));
  expect(write).toHaveBeenCalledWith(value);
  expect(screen.getByRole("status").textContent).toBe("Đã sao chép.");
});

it("AD10 reports clipboard failure without claiming success", async () => {
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
  render(<CopyReference value="short" label="mã truy vết" />);
  expect(screen.getByTitle("short").textContent).toBe("short");
  await user.click(screen.getByRole("button", { name: "Sao chép mã truy vết short" }));
  expect(screen.getByRole("status").textContent).toBe("Không sao chép được. Chọn mã để sao chép thủ công.");
  expect(screen.getByText("short")).toBeTruthy();
});
