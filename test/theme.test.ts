import test from "node:test";
import assert from "node:assert/strict";
import { storedTheme } from "../src/web/theme.ts";

test("dark defaults on and existing light preferences survive", () => {
  assert.equal(storedTheme(null), "dark");
  assert.equal(storedTheme("unknown"), "dark");
  assert.equal(storedTheme("dark"), "dark");
  assert.equal(storedTheme("light"), "light");
});
