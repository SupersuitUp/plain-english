// A message quoted for sending is the words the operator approves, not instructions to rewrite (supersuit-dev#5725,
// Maxwell Turner). A skill step that says `Pluma texts the operator: "... Nothing has been sent."` drew a passive-voice
// finding on the quoted text, and a sentence quoting a whole text drew a length finding for the quote's words.
// The property: a double-quoted span that follows a colon or a verb of saying (texts, says, writes, ...) is left out
// of the passive-voice, one-step and length rules, while the sentence around it is still checked, and a quote that
// follows nothing of the kind is checked as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as D from "../src/index.mjs";

const P = D.createChecker({});
const rules = (fs) => fs.map((f) => f.rule);

test("a quoted message after a colon draws no passive-voice finding (supersuit-dev#5725)", () => {
  const s = "Pluma texts the operator: \"November commissions are in your Drafts: A USD 1, B USD 2. Nothing has been sent.\"";
  assert.deepEqual(rules(P.check(s, { kind: "doc" })).filter((r) => r === "passive-voice"), []);
});

test("a long quoted message after a verb of saying does not count toward the sentence's length", () => {
  const quote = "Your sign-in code is ready and it will stop working in ten minutes so please use it soon or ask the app for a brand new one before the end of the day today";
  const s = `Pluma says "${quote}" to the operator.`;
  assert.ok(D.words(quote).length > 25);
  const fs = P.check(s, { kind: "doc" });
  assert.ok(!rules(fs).includes("description-length"), JSON.stringify(fs));
  assert.ok(!rules(fs).includes("instruction-length"), JSON.stringify(fs));
});

test("curly quotes are a quoted message too", () => {
  const s = "The app writes: “Nothing has been sent.”";
  assert.ok(!rules(P.check(s, { kind: "doc" })).includes("passive-voice"));
});

test("the sentence around a quoted message is still checked", () => {
  const s = "The report is sent by the app, which texts the operator: \"All done.\"";
  assert.ok(rules(P.check(s, { kind: "doc" })).includes("passive-voice"));
});

test("a finding on the sentence around a quote still shows the quote's words", () => {
  const s = "The report is sent by the app, which texts the operator: \"All done.\"";
  const f = P.check(s, { kind: "doc" }).find((x) => x.rule === "passive-voice");
  assert.match(f.text, /"All done\."/);
});

test("a quote that follows no colon or verb of saying is checked as before", () => {
  const s = "The \"report is sent\" step comes last.";
  assert.ok(rules(P.check(s, { kind: "doc" })).includes("passive-voice"));
});
