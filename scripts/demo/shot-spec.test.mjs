import assert from "node:assert/strict";
import test from "node:test";
import { parseShotSpec } from "./shot-spec.mjs";

test("keeps query values, extra equals signs, fragments and class placeholders", () => {
  for (const path of ["/sign-in", "/parent/needs/new?mode=IN_PERSON&ward=00004",
    "/admin/verifications?id=a=b#details", "{class}/sessions?from=2026-12-16"]) {
    assert.deepEqual(parseShotSpec(`screen=${path}`), ["screen", path]);
  }
});

test("rejects missing screenshot names or paths", () => {
  for (const spec of ["screen", "=/path", "screen=", ""]) {
    assert.throws(() => parseShotSpec(spec), /name=path/);
  }
});
