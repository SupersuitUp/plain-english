// A code span leaves the counted text, so "is `code`, run with" read as "is , run with", and the comma went with the
// words: the checker reported "is run" in a sentence with no passive (plain-english#2). Punctuation between the form of
// "be" and the next word ends the phrase, and a passive on its own side of the punctuation is still found.
import { test } from "node:test";
import assert from "node:assert/strict";
import { check } from "../src/index.mjs";

const passives = (md) => check(md, { kind: "doc" }).filter((f) => f.rule === "passive-voice").map((f) => f.words);

test("a participle after a comma, colon, semicolon or dash does not pair with the be verb before it", () => {
  for (const s of [
    "The database is `db-name`, run with `--env pc`.",
    "The status is: closed by hand.",
    "The default is `on`; changed values stay.",
    "The folder is `x-y` — built by the script.",
    "The name is `a-b`, not written anywhere.",
    "It is what it is, written by hand.",
  ]) assert.deepEqual(passives(`# T\n\n${s}\n`), [], s);
});

test("a real passive is still found, beside a code span, after punctuation, and around a set-off adverb", () => {
  for (const [s, want] of [
    ["The database is run with `--env pc`.", "is run"],
    ["For `x-y`, the card is sent by the app.", "is sent"],
    ["The folder is `x-y`, and the file is written later.", "is written"],
    ["The card is, finally, sent.", "is finally sent"],
    ["The card is \"sent\" by the app.", "is sent"],
  ]) assert.deepEqual(passives(`# T\n\n${s}\n`), [want], s);
});
