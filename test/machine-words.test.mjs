// Machine words: the tokens that do not belong in a sentence a person reads, and the label fit that never cuts a word.
import { test } from "node:test";
import assert from "node:assert/strict";
import { machineWords, fitLabel, stripTicks } from "../src/index.mjs";

test("machineWords names file names, paths, commit ids and backticks, and nothing else", () => {
  assert.deepEqual(machineWords("The notes are closed (STATE.md), so the only open item is the ruling."), ["STATE.md"]);
  assert.deepEqual(machineWords("delete README.md and admin-recurring-tasks.md, archive the rest"), ["README.md", "admin-recurring-tasks.md"]);
  assert.deepEqual(machineWords("see projects/2026-08-30-alpha/STATE.md and commit 3f2a9c1 in owner/repo-name"),
    ["STATE.md", "projects/2026-08-30-alpha/STATE.md", "owner/repo-name", "3f2a9c1"]);
  assert.deepEqual(machineWords("run `gt.sh today` under ~/.agents/skills"), ["`gt.sh today`", "gt.sh", "~/.agents/skills"]);
  // English that looks like a token is still English.
  assert.deepEqual(machineWords("and/or 24/7 yes/no, defaced and effaced, a decade of facade"), []);
  assert.deepEqual(machineWords("The old chores list goes; the two duplicate pages get archived."), []);
  assert.deepEqual(machineWords(""), []);
  assert.deepEqual(machineWords(null), []);
});

test("fitLabel breaks at a clause or a word, never inside one, and keeps the remainder", () => {
  const a = fitLabel("Full curation: mark all five buckets, pull the keeps into the design tool, write the one sentence");
  assert.equal(a.label, "Full curation");
  assert.equal(a.rest, "mark all five buckets, pull the keeps into the design tool, write the one sentence");
  const b = fitLabel("Adopt the proposal as written (delete the two files, archive the rest of the folder now)");
  assert.equal(b.label, "Adopt the proposal as written");
  assert.equal(b.rest, "delete the two files, archive the rest of the folder now");
  const c = fitLabel("Keep the rule but tweak the four lanes so the legal lane folds into housing and the rest stay");
  assert.ok(c.label.length <= 60, c.label);
  assert.match(c.label, /\w$/, "ends on a whole word");
  assert.equal(`${c.label} ${c.rest}`, "Keep the rule but tweak the four lanes so the legal lane folds into housing and the rest stay", "nothing said is lost");
  assert.deepEqual(fitLabel("Send it"), { label: "Send it", rest: "" });
  assert.deepEqual(fitLabel("  Send   it  "), { label: "Send it", rest: "" });
  const d = fitLabel("x".repeat(70));
  assert.equal(d.label.length, 60, "one unbroken token gets the hard cut, which is the only cut there is");
  assert.equal(d.rest.length, 10);
});

test("stripTicks keeps the words and drops the marks", () => {
  assert.equal(stripTicks("run `the sync` now"), "run the sync now");
  assert.equal(stripTicks(undefined), "");
});

test("plain numbers and dates are words, while commit ids and paths still fire (supersuit-dev#5738)", () => {
  // Each of these was refused as a name on disk: a run of 7+ digits read as a commit id, two slashes read as a path.
  const plain = [
    "A customer emails: \"Can you send me a copy of invoice 1007263?\"",
    "Call her back on 2125551234 after lunch.",
    "Print the statement dated 12/04/2026 (MM/DD/YYYY).",
    "The year-first form 2026/12/05 and the short form 12/05/26 are dates too.",
    "Write it as DD/MM/YYYY or YYYY/MM/DD.",
    "The meeting is on 2026-12-05, or 12/05, or Dec 5.",
  ];
  let checked = 0;
  for (const line of plain) { assert.deepEqual(machineWords(line), [], line); checked++; }
  assert.equal(checked, plain.length);
  // The real thing is still caught.
  assert.deepEqual(machineWords("commit a1b2c3d broke it"), ["a1b2c3d"]);
  assert.deepEqual(machineWords("commit 3f2a9c1 broke it"), ["3f2a9c1"]);
  assert.deepEqual(machineWords("it lives in .agents/state/x"), [".agents/state/x"]);
  assert.deepEqual(machineWords("see projects/alpha/notes"), ["projects/alpha/notes"]);
  assert.deepEqual(machineWords("see 2026/alpha/notes"), ["2026/alpha/notes"]);
});
