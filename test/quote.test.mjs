// Every finding on a line with inline code quotes the line as written (plain-english#1, the source half of
// supersuit-dev#6015): the code spans are still left out of the word count, but the finding carries `quote`, the
// sentence as written, and the line a person reads (describe) shows it. `text` stays the stripped sentence, so ratchet
// fingerprints do not move.
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, describe, proseOf, sentenceQuotes, lineQuote } from "../src/index.mjs";

const LONG = "The run reads each Codex log's `model` and `effort` lines and then writes one short summary line for every session it finds, so the operator can compare them later in the week.";

test("a length finding on a line with inline code quotes the code spans", () => {
  const fs = check(LONG, { kind: "doc" }).filter((f) => f.rule === "description-length");
  assert.equal(fs.length, 1, JSON.stringify(fs));
  const [f] = fs;
  assert.match(f.quote, /`model` and `effort` lines/);
  assert.doesNotMatch(f.text, /`/, "the counted text still leaves the code out");
  assert.match(f.words, /^\d+ words$/);
  assert.equal(Number(f.words.split(" ")[0]), 30, "the code words are not counted");
  assert.match(describe(f), /`model` and `effort` lines/, "the line a person reads shows the code");
});

test("each sentence of a multi-sentence line quotes only its own code spans", () => {
  const md = `Open \`a.md\` first. ${LONG.replace("The run", "Then the run")}`;
  const [f] = check(md, { kind: "doc" }).filter((x) => x.rule === "description-length");
  assert.ok(f, "the long sentence is found");
  assert.ok(f.quote.startsWith("Then the run reads each Codex log's `model`"), f.quote);
  assert.doesNotMatch(f.quote, /a\.md/);
});

test("a line with no inline code carries no quote, and proseOf units compare as before", () => {
  const plain = LONG.replace(/`/g, "");
  const [f] = check(plain, { kind: "doc" }).filter((x) => x.rule === "description-length");
  assert.ok(f);
  assert.equal(f.quote, undefined);
  assert.deepEqual(proseOf("Tap `Done` now."), [{ text: "Tap now.", line: 1 }]);
  assert.deepEqual(proseOf("`only code`"), []);
});

test("a jargon finding on a line with code quotes the whole line as written", () => {
  const fs = check("Run `x` then open the repo.", { kind: "doc" }).filter((x) => x.rule === "jargon" && x.words === "repo");
  assert.equal(fs.length, 1);
  assert.equal(fs[0].quote, "Run `x` then open the repo.");
});

test("code holding angle brackets is quoted whole, not cut by the HTML-tag step", () => {
  const md = "Each helper writes the batch file its `BRIEF=` line names (`<SCRATCH>/<source>-batch-<n>.jsonl`), checks it, and prints its path, one line for each chat with pictures, and any other lines it has to report back.";
  const [f] = check(md, { kind: "doc" }).filter((x) => x.rule === "description-length");
  assert.ok(f, "the long sentence is found");
  assert.ok(f.quote.includes("(`<SCRATCH>/<source>-batch-<n>.jsonl`)"), f.quote);
  assert.ok(f.quote.includes("`BRIEF=`"), f.quote);
});

test("the package exports the two quote readers", () => {
  const [u] = proseOf("Tap `Done` now.");
  assert.equal(lineQuote(u), "Tap `Done` now.");
  assert.deepEqual(sentenceQuotes(u), ["Tap `Done` now."]);
});
