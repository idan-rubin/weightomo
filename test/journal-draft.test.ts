import assert from "node:assert/strict";
import test from "node:test";
import { draftRecovery } from "../src/web/sheet.ts";

test("a hidden draft survives failed journal reads and is restored only to its owner", () => {
  let restores = 0;
  const recover = draftRecovery("journal-a", () => {
    restores++;
  });
  assert.equal(recover(undefined), false);
  assert.equal(recover(undefined), false);
  assert.equal(restores, 0);
  assert.equal(recover("journal-a"), true);
  assert.equal(recover("journal-a"), true);
  assert.equal(restores, 1);
});

test("a change of journal or confirmed sign-out discards the suspended draft", () => {
  for (const visitor of ["journal-b", null]) {
    const recover = draftRecovery("journal-a", () => assert.fail("Exposed a discarded draft"));
    assert.equal(recover(undefined), false);
    assert.equal(recover(visitor), true);
    assert.equal(recover("journal-a"), true);
  }
});
