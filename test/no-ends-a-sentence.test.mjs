// #4: "no." was read as the short form of "number", so a sentence that ends in the word "no" joined the next one.
import test from "node:test";
import assert from "node:assert/strict";
import { sentences } from "../src/index.mjs";

test("a sentence that ends in the word no ends there", () => {
  assert.deepEqual(sentences("They said no. The founder waits."), ["They said no.", "The founder waits."]);
  assert.deepEqual(sentences("The answer is No."), ["The answer is No."]);
});

test("No. before a number is still the short form", () => {
  assert.deepEqual(sentences("See No. 5 for the steps."), ["See No. 5 for the steps."]);
  assert.deepEqual(sentences("See no. 5 for the steps. Then stop."), ["See no. 5 for the steps.", "Then stop."]);
});
