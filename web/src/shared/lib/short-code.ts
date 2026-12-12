/** "7f3a9c21": the short code of an opaque UUID for display in admin tables and headers. */
export function shortCode(id: string): string {
  return id.replaceAll("-", "").slice(0, 8);
}
