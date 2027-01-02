// A name such as macOS or iPhone starts a sentence, though its first letter is small (supersuit-dev#9058).
import { test } from "node:test";
import assert from "node:assert/strict";
import { sentences } from "../src/text.mjs";

test("a sentence that starts with macOS, iPhone or iMessage is its own sentence", () => {
  for (const name of ["macOS", "iPhone", "iMessage", "iOS"]) {
    assert.deepEqual(sentences(`Pluma asks for the phone. ${name} shows a box.`), ["Pluma asks for the phone.", `${name} shows a box.`]);
  }
});

test("a short form or an ordinary small word after a full stop still does not start one", () => {
  assert.deepEqual(sentences("See e.g. iPhone settings."), ["See e.g. iPhone settings."]);
  assert.deepEqual(sentences("Open the app. then wait."), ["Open the app. then wait."]);
});
