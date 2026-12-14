// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertAccessibleControls, assertHeadingOrder } from "@/shared/test/a11y";
import PublicLayout from "./layout";
import HomePage from "./page";

afterEach(cleanup);

describe("WEB01 public introduction page and layout", () => {
  it("renders complete introduction content without placeholders, internal codes, or API fetches", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const { container } = render(
      <PublicLayout params={Promise.resolve({})}>
        <HomePage />
      </PublicLayout>,
    );

    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toContain("Kết nối phụ huynh và gia sư minh bạch, có kiểm chứng");

    // Required header/footer/CTA navigation links
    expect(screen.getAllByRole("link", { name: "TutorBridge" }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole("link", { name: "Hướng dẫn và chính sách" }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("link", { name: "Xem hướng dẫn và chính sách" }).getAttribute("href")).toBe("/huong-dan");
    expect(screen.getByRole("link", { name: "Chuyển tới đăng nhập quản trị" }).getAttribute("href")).toBe(
      "/admin/sign-in",
    );

    // Landmarks & accessibility
    expect(container.querySelector("header")).toBeTruthy();
    expect(container.querySelector("main#public-main")).toBeTruthy();
    expect(container.querySelector("footer")).toBeTruthy();
    assertHeadingOrder(container);
    assertAccessibleControls(container);

    // No placeholder remnants, internal screen IDs, raw enums, or fabricated commercial SLAs
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/Sắp ra mắt|ComingSoon|Placeholder/i);
    expect(text).not.toMatch(/\b(WEB0[12]|GS0[1-8]|AD0[1-9]|AD10|PH01|VIEW_ORIGINAL|PARTIAL|PRIVACY)\b/);
    expect(text).not.toMatch(/99,9%|10\.000|cam kết 100%|miễn phí vĩnh viễn/i);
    expect(text).toContain("Giai đoạn thí điểm");
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockRestore();
  });

  it("uses Tailwind CSS variables cleanly without raw hex colors in page source", () => {
    const pageSource = readFileSync(resolve(__dirname, "page.tsx"), "utf8");
    const layoutSource = readFileSync(resolve(__dirname, "layout.tsx"), "utf8");
    expect(pageSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(layoutSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
