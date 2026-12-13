import { expect } from "vitest";

/**
 * Verifies heading hierarchy (AT14 / WCAG 1.3.1): optionally requires one `<h1>` and ensures
 * heading levels never skip (for example `h1` -> `h3`).
 */
export function assertHeadingOrder(container: HTMLElement, options: { requireH1?: boolean } = {}): void {
  const { requireH1 = true } = options;
  const headings = Array.from(container.querySelectorAll<HTMLHeadingElement>("h1, h2, h3, h4, h5, h6"));
  const levels = headings.map((el) => Number(el.tagName.slice(1)));

  if (requireH1) {
    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    expect(levels[0]).toBe(1);
  }

  for (let i = 1; i < levels.length; i += 1) {
    expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
  }
}

function textFromLabelledBy(element: HTMLElement, root: HTMLElement): string {
  const raw = element.getAttribute("aria-labelledby");
  if (!raw) return "";
  return raw
    .split(/\s+/)
    .map((id) => root.querySelector(`#${CSS.escape(id)}`)?.textContent?.trim() ?? document.getElementById(id)?.textContent?.trim() ?? "")
    .filter(Boolean)
    .join(" ");
}

function textFromAssociatedLabel(element: HTMLElement, root: HTMLElement): string {
  const id = element.getAttribute("id");
  if (id) {
    const label = root.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (label?.textContent?.trim()) return label.textContent.trim();
  }
  const wrappingLabel = element.closest("label");
  if (!wrappingLabel) return "";
  const clone = wrappingLabel.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("input, select, textarea").forEach((control) => control.remove());
  return clone.textContent?.trim() ?? "";
}

function accessibleControlName(element: HTMLElement, root: HTMLElement): string {
  const ariaLabel = element.getAttribute("aria-label")?.trim();
  if (ariaLabel) return ariaLabel;

  const labelledBy = textFromLabelledBy(element, root);
  if (labelledBy) return labelledBy;

  const tag = element.tagName.toLowerCase();
  if (tag === "input" || tag === "select" || tag === "textarea") {
    const labelText = textFromAssociatedLabel(element, root);
    if (labelText) return labelText;
    if (tag === "input") {
      const type = (element as HTMLInputElement).type;
      if (type === "submit" || type === "button" || type === "reset") {
        return (element as HTMLInputElement).value.trim();
      }
    }
    return "";
  }

  const text = element.textContent?.trim();
  if (text) return text;

  const namedChild = element.querySelector<HTMLElement>("[aria-label], img[alt]");
  if (namedChild) {
    return namedChild.getAttribute("aria-label")?.trim() ?? namedChild.getAttribute("alt")?.trim() ?? "";
  }

  return element.getAttribute("title")?.trim() ?? "";
}

/**
 * Verifies every interactive button, link, and form control in `container` has a non-empty
 * accessible name (AT14 / NFR12), and form inputs/selects/textareas do not rely on placeholders.
 */
export function assertAccessibleControls(container: HTMLElement): void {
  const controls = Array.from(
    container.querySelectorAll<HTMLElement>('button, a[href], input:not([type="hidden"]), select, textarea'),
  );
  for (const control of controls) {
    const name = accessibleControlName(control, container);
    expect(name, `Missing accessible name on <${control.tagName.toLowerCase()} id="${control.id}">`).not.toBe("");
  }
}
