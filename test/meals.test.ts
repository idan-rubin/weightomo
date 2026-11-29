import assert from "node:assert/strict";
import test from "node:test";
import { updateMeal } from "../src/web/meal-editor.ts";
import type { Day, Entry } from "../src/domain/model.ts";

const yogurt: Entry = {
  id: "meal-id",
  label: "Yogurt",
  time: "3:05 PM",
  kcal: 100,
  beforeCorrection: 200,
};

test("adding a meal preserves the unitemized part of the intake and unrelated health data", () => {
  const day: Day = { intake: 800, burn: 1900, intakeLow: 760, intakeHigh: 850, entries: [yogurt] };
  const result = updateMeal(day, { kind: "add", meal: { label: " Pear ", kcal: 90 } });
  assert.equal(result.intake, 890);
  assert.equal(result.burn, day.burn);
  const added = result.entries?.[0];
  assert.ok(added?.id);
  assert.deepEqual(added, { id: added.id, label: "Pear", kcal: 90, time: "Manually logged" });
  assert.equal(result.entries?.[1]?.beforeCorrection, 200);
  assert.equal(day.entries?.length, 1);
  assert.equal(day.intake, 800);
  assert.equal(result.intakeLow, undefined);
  assert.equal(result.intakeHigh, undefined);
});

test("manual portion edits invalidate a previous correction and preserve the entry time", () => {
  const day: Day = { intake: 1700, entries: [yogurt], closed: true };
  const result = updateMeal(day, { kind: "edit", index: 0, meal: { label: "Yogurt", kcal: 150 } });
  assert.equal(result.intake, 1750);
  assert.equal(result.closed, true);
  assert.deepEqual(result.entries?.[0], {
    id: "meal-id",
    label: "Yogurt",
    time: "3:05 PM",
    kcal: 150,
  });
  assert.equal(yogurt.beforeCorrection, 200);
});

test("renaming a meal preserves its identifier and calorie bounds", () => {
  const day: Day = { intake: 100, intakeLow: 80, intakeHigh: 120, entries: [yogurt] };
  const result = updateMeal(day, { kind: "edit", index: 0, meal: { label: "Apple", kcal: 100 } });
  assert.equal(result.intakeLow, 80);
  assert.equal(result.intakeHigh, 120);
  assert.equal(result.entries?.[0]?.id, "meal-id");
  assert.equal(result.entries?.[0]?.beforeCorrection, undefined);
});

test("removing the final meal reopens an empty log, but preserves any unitemized calories", () => {
  const logged: Day = { intake: 100, closed: true, entries: [yogurt] };
  const empty = updateMeal(logged, { kind: "remove", index: 0 });
  assert.equal(empty.intake, null);
  assert.equal(empty.closed, false);
  assert.deepEqual(empty.entries, []);
  const remaining = updateMeal({ ...logged, intake: 130 }, { kind: "remove", index: 0 });
  assert.equal(remaining.intake, 30);
  assert.equal(remaining.closed, true);
});

test("a previously blank log can distinguish recorded zero calories from missing intake", () => {
  const result = updateMeal({}, { kind: "add", meal: { label: "Water", kcal: 0 } });
  assert.equal(result.intake, 0);
  assert.equal(result.entries?.length, 1);
});

test("rejects invalid inputs and an out-of-date entry index", () => {
  assert.throws(
    () => updateMeal({}, { kind: "add", meal: { label: "  ", kcal: 200 } }),
    RangeError,
  );
  assert.throws(
    () => updateMeal({}, { kind: "add", meal: { label: "Lunch", kcal: -10 } }),
    RangeError,
  );
  assert.throws(
    () => updateMeal({}, { kind: "edit", index: 1, meal: { label: "Lunch", kcal: 200 } }),
    RangeError,
  );
});
