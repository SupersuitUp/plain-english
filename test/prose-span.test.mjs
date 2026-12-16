// A long prose sentence wrapped in backticks is still prose (ContinentalWorks/supersuit-dev#6311). Only a span that
// looks like code (one token, a short name of at most four words, or a command, path or flag) leaves the count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, proseOf, isCodeSpan } from "../src/index.mjs";

const SENTENCE = "The skill asks the operator whether they want Pluma to draft the reply now or wait until the morning, when they have read the thread and notes.";

test("the anchor sentence is 27 words and is reported without backticks", () => {
  assert.equal(SENTENCE.split(/\s+/).length, 27);
  assert.ok(check(SENTENCE, { kind: "doc" }).some((f) => f.rule === "description-length"));
});

test("a backticked 27-word prose sentence is still reported as description-length", () => {
  const fs = check(`\`${SENTENCE}\``, { kind: "doc" });
  assert.ok(fs.some((f) => f.rule === "description-length"), JSON.stringify(fs));
});

test("a backticked prose span inside a sentence still counts toward its length", () => {
  const md = `Ask them this: \`${SENTENCE.slice(0, -1)}?\``;
  assert.ok(check(md, { kind: "doc" }).some((f) => /-length$/.test(f.rule)));
});

test("spans that look like code stay blanked", () => {
  const spans = [
    "npm run build",
    "--flag",
    "path/to/file.mjs",
    "only code",
    "install-skill.mjs <name> --from <draft> --map <draft map> --dry-run",
    "git commit -m \"a short message for the record\" -- file.mjs",
  ];
  for (const code of spans) assert.deepEqual(proseOf(`Run \`${code}\` now.`), [{ text: "Run now.", line: 1 }], code);
});

// A backticked search query or snake_case name is code, however many words it splits into
// (ContinentalWorks/supersuit-dev#6896): `words()` splits on "_" and ":", so `from:cox newer_than:7d` came to five
// words and was read as prose, and `newer_than` was flagged as jargon.
test("a search query or snake_case name in backticks is code", () => {
  assert.equal(isCodeSpan("from:cox newer_than:7d"), true);
  assert.equal(isCodeSpan("is:unread older_than:30d label:inbox"), true);
  assert.equal(isCodeSpan("set the max_retry_count value for each one"), true);
});

test("a search query in backticks leaves the prose of the line", () => {
  const units = proseOf("Search, query `from:cox newer_than:7d`.");
  assert.equal(units.length, 1);
  assert.ok(!units.some((u) => /newer|than|cox/.test(u.text)), JSON.stringify(units));
});

test("prose spans with a colon or a time stay prose", () => {
  const prose = [
    "this is a long prose sentence here",
    "Note: the operator reads the whole thread before the reply",
    "At 10:30 the operator reads the whole thread again",
    "the ratio is 3:1 for most of the long replies",
    SENTENCE,
  ];
  for (const s of prose) assert.equal(isCodeSpan(s), false, s);
});
