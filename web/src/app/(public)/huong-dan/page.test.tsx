// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertAccessibleControls, assertHeadingOrder } from "@/shared/test/a11y";
import GuidePage from "./page";
import PublicLayout from "../layout";

afterEach(cleanup);

describe("WEB02 guide and privacy policy page", () => {
  it("renders all five sections, retention table, deletion limitation warning, and navigation links", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const { container } = render(
      <PublicLayout params={Promise.resolve({})}>
        <GuidePage />
      </PublicLayout>,
    );

    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toBe("Hướng dẫn và chính sách");

    // Table of contents anchors and section headings
    expect(screen.getByRole("navigation", { name: "Mục lục hướng dẫn" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "1. Hướng dẫn dành cho phụ huynh" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "2. Hướng dẫn dành cho gia sư" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "3. Phạm vi thí điểm" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "4. Chính sách dữ liệu, lưu trữ và xóa tài khoản" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "5. Hỗ trợ và liên hệ" })).toBeTruthy();

    // Required policy points: pilot notice, retention table, 24h access ceiling, downloaded copy warning
    expect(screen.getByRole("table", { name: "Thời hạn lưu trữ theo từng nhóm dữ liệu" })).toBeTruthy();
    expect(screen.getByText(/tối đa 24 giờ/)).toBeTruthy();
    expect(screen.getByText(/không thể xóa từ xa các tệp hoặc bản sao/)).toBeTruthy();
    expect(screen.getByText(/áp lại nhật ký xóa trước khi mở dịch vụ/)).toBeTruthy();

    // Links back to landing & admin sign-in
    expect(screen.getByRole("link", { name: "Quay lại trang giới thiệu" }).getAttribute("href")).toBe("/");
    expect(screen.getAllByRole("link", { name: "Đăng nhập quản trị" }).length).toBeGreaterThanOrEqual(1);

    assertHeadingOrder(container);
    assertAccessibleControls(container);

    // No placeholders, internal codes, raw enums, fabricated SLAs, or network fetches
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/Sắp ra mắt|ComingSoon|Placeholder/i);
    expect(text).not.toMatch(/\b(WEB0[12]|GS0[1-8]|AD0[1-9]|AD10|PH01|VIEW_ORIGINAL|PARTIAL|PRIVACY|DB_CONTENT)\b/);
    expect(text).not.toMatch(/99,9%|10\.000|cam kết 100%|miễn phí vĩnh viễn/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockRestore();
  });

  it("uses Tailwind CSS variables cleanly without raw hex colors", () => {
    const source = readFileSync(resolve(__dirname, "page.tsx"), "utf8");
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
