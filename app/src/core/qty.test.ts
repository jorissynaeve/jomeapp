import { test } from "node:test";
import assert from "node:assert/strict";
import { canStep, stepQty } from "./qty.ts";

test("meer: leeg -> 2 -> 3, maximum 999", () => {
  assert.equal(stepQty("", 1), "2");
  assert.equal(stepQty("2", 1), "3");
  assert.equal(stepQty("998", 1), "999");
  assert.equal(stepQty("999", 1), "999");
});

test("minder: 3 -> 2 -> leeg, en nooit onder 1", () => {
  assert.equal(stepQty("3", -1), "2");
  assert.equal(stepQty("2", -1), "");
  assert.equal(stepQty("", -1), "");
  assert.equal(stepQty("1", -1), "");
  assert.equal(stepQty("0", 1), "2");
});

test("spaties en voorloopnullen", () => {
  assert.equal(stepQty(" 4 ", 1), "5");
  assert.equal(stepQty("03", 1), "4");
});

test("vrije tekst blijft ongemoeid en krijgt geen knoppen", () => {
  assert.equal(stepQty("500 g", 1), "500 g");
  assert.equal(stepQty("2 kg", -1), "2 kg");
  assert.equal(canStep("500 g"), false);
  assert.equal(canStep(""), true);
  assert.equal(canStep("12"), true);
});
