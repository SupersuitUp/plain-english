// The plain-English check (Simplified Technical English, ASD-STE100), rule by rule, ported from the tests of the
// product it was extracted from. Each test is a rule that fails when that rule is taken out of the code or its rule
// data. Product words (a namespaced skill name, a product's own jargon, a taught term) come in through config, as a
// product that uses the package passes them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname, posix, win32 } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as D from "../src/index.mjs";
import { baselineKey } from "../src/cli.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(ROOT, "bin", "plain-english.mjs");
// A product's config, the shape the origin passes: its namespaced skills, its own jargon words, its taught terms, the
// plain words its glossary lists, and its agent as the writer.
const PRODUCT_RULES = D.extendRules(D.DEFAULT_RULES, {
  jargon: {
    words: [{ word: "approve card", fix: "say \"the card that asks for your yes\"" }, { word: "superharness conformance", fix: "say \"works with your coding app\"" },
      { word: "frapp", fix: "say \"supertool\"" }, { word: "frapps", fix: "say \"supertools\"" }],
    patterns: [{ id: "skill-name", re: "\\b(?:supersuit|cw):[a-z][\\w-]+\\b", flags: "g", fix: "say what the skill does, not its name" }],
  },
  canon: { taught: ["superproject"] },
});
const EVERYDAY = new Set(["workspace", "document"]);
const P = { ...D, ...D.createChecker({
  rules: PRODUCT_RULES, skills: ["send-message", "process-transcript"], isEveryday: (t) => EVERYDAY.has(t),
  canon: ["superchoice", "superproject"],
  agent: { name: "Pluma", readers: ["freeda", "pluma", "agent", "next-session", "the next session", "self"], voices: ["pluma"] },
}) };
P.RULES = PRODUCT_RULES;
const rules = (fs) => fs.map((f) => f.rule);
const has = (fs, rule, words) => fs.some((f) => f.rule === rule && (words === undefined || f.words === words));
test("an instruction is at most 20 words and a description at most 25", () => {
  const instr21 = "Open the list on your phone and pick the card that you want to change before the end of the day today.";
  assert.equal(P.words(instr21).length, 22);
  assert.ok(has(P.check(instr21, { kind: "message" }), "instruction-length"));
  const instr20 = "Open the list on your phone and pick the card that you want to change before the end.";
  assert.ok(!has(P.check(instr20, { kind: "message" }), "instruction-length"));
  const desc = "The list on your phone shows every card that is waiting for you, with the newest card at the top and the oldest card at the bottom.";
  assert.ok(P.words(desc).length > 25);
  assert.ok(has(P.check(desc, { kind: "message" }), "description-length"));
  const desc24 = "The list on your phone shows every card that waits for you, with the newest card at the top of it.";
  assert.deepEqual(rules(P.check(desc24, { kind: "message" })), []);
});

test("a sentence ends at a full stop, but not at e.g., a version number or a decimal", () => {
  assert.deepEqual(P.sentences("Tap Save. Then wait. Version 6.31.0 is out, e.g. on the phone."), ["Tap Save.", "Then wait.", "Version 6.31.0 is out, e.g. on the phone."]);
});

test("a UI label or button with no sentence end is at most 6 words", () => {
  assert.ok(has(P.check("Pluma starts a session that finds and fixes what broke", { kind: "ui" }), "label-length", "10 words"));
  assert.deepEqual(P.check("Pluma starts it", { kind: "ui" }), []);
  assert.deepEqual(P.check("Move to drawer", { kind: "ui" }), []);
  // The same words in a message are a description, not a label.
  assert.ok(!has(P.check("Pluma starts a session that finds and fixes what broke", { kind: "message" }), "label-length"));
});

test("passive voice is found, with an allow-list for the real cases", () => {
  assert.ok(has(P.check("The card is sent by Pluma.", { kind: "message" }), "passive-voice", "is sent"));
  assert.ok(has(P.check("Your draft was quickly written.", { kind: "message" }), "passive-voice", "was quickly written"));
  assert.ok(has(P.check("The link gets copied to the phone.", { kind: "message" }), "passive-voice", "gets copied"));
  for (const ok of ["The job is done.", "Your Mac is signed in.", "This step is called Review.", "We need a seed.", "It is ready.", "Pluma sends the card."]) {
    assert.ok(!has(P.check(ok, { kind: "message" }), "passive-voice"), ok);
  }
});

test("an instruction holds one step", () => {
  assert.ok(has(P.check("Tap Save, then open the list.", { kind: "message" }), "one-step", ", then open"));
  assert.ok(has(P.check("Open Settings and tap Notices.", { kind: "message" }), "one-step", "and tap"));
  assert.deepEqual(P.check("Tap Save.", { kind: "message" }), []);
  // A description that names two actions is not an instruction.
  assert.ok(!has(P.check("Pluma saves it and sends the link.", { kind: "message" }), "one-step"));
});

test("jargon: paths and file names, skill names and slash commands, flags, code names and internal words", () => {
  const cases = [
    ["Open STATE.md now.", "STATE.md"],
    ["It lives in projects/alpha/notes.", "projects/alpha/notes"],
    ["Run /supersuit:run-a-review now.", "/supersuit:run-a-review"],
    ["The supersuit:run-a-review skill does it.", "supersuit:run-a-review"],
    ["Add --force to it.", "--force"],
    ["Set HELM2_FREEDOM_ROOT first.", "HELM2_FREEDOM_ROOT"],
    ["It reads nextAction for you.", "nextAction"],
    ["It reads next_action for you.", "next_action"],
    ["Open the repo.", "repo"],
    ["The slug is wrong.", "slug"],
    ["This is your frontier.", "frontier"],
    ["Use the approve card.", "approve card"],
    ["It came from source acme-weekly-call.", "source acme-weekly-call"],
    ["It passed superharness conformance.", "superharness conformance"],
    ["Pluma fixes supersuit-dev#1051 today.", "supersuit-dev#1051"],
    ["See issue #1051 for it.", "#1051"],
    ["It writes the real sent.log now.", "sent.log"],
    ["Open notes.rtf now.", "notes.rtf"],
    ["The send-message tests write to it.", "send-message"],
    ["Pluma runs process-transcript on it.", "process-transcript"],
  ];
  for (const [text, word] of cases) assert.ok(has(P.check(text, { kind: "message" }), "jargon", word), `${text} -> ${word}`);
  assert.ok(has(P.check("Pluma runs fix-the-widget.", { kind: "message", skills: ["fix-the-widget"] }), "jargon", "fix-the-widget"), "a skill the caller names");
  for (const ok of ["Open it on your iPhone.", "Send it in iMessage.", "Pick and/or skip, 24/7.", "Tap the card.",
    "Book the follow-up, e.g. on Tuesday at 9 a.m.", "Do a check-in, i.e. a short call.", "It is your #1 job.",
    "Open garysheng.com on your phone.", "Read it day-to-day.", "Sign off on the set-up.", "Work test-first.",
    "Keep the do-not-contact list."]) {
    assert.ok(!has(P.check(ok, { kind: "message" }), "jargon"), ok);
  }
});

test("jargon: an npm package name and a note in parentheses that talks code", () => {
  const title = "Pluma files and fixes the recount teardown flake in @supersuit/suggest-a-change (guard recount with the mounted ref)";
  const fs = P.check(title, { kind: "message" });
  assert.ok(has(fs, "jargon", "@supersuit/suggest-a-change"), "a scoped package name");
  assert.ok(has(fs, "jargon", "(guard recount with the mounted ref)"), "a code note in parentheses");
  for (const [text, word] of [["Pluma updates @types/node today.", "@types/node"], ["Pluma fixes the test (a null in the payload).", "(a null in the payload)"],
    ["Pluma reruns the check (it was flaky).", "(it was flaky)"]]) assert.ok(has(P.check(text, { kind: "message" }), "jargon", word), `${text} -> ${word}`);
  for (const ok of ["Pluma books the room (the one by the window).", "Write to ada@example.com/today.", "Ada picks the venue (Friday or Saturday).",
    "Pluma sends the draft (two pages)."]) assert.ok(!has(P.check(ok, { kind: "message" }), "jargon"), ok);
});

test("a canon term in UI text must be taught; in a doc it is allowed", () => {
  const canon = P.canonTermsFrom("- [Superchoice](https://wiki.example/superchoice): superchoice\n- [Superproject](https://wiki.example/sp): superproject\n- [Workspace](https://wiki.example/ws): workspace, document");
  // "workspace" and "document" have a page but read as plain English (isEveryday), so they are no canon term to teach.
  assert.deepEqual(canon.sort(), ["superchoice", "superproject"]);
  const ui = P.check("Make a superchoice in your superproject.", { kind: "ui", canon });
  assert.ok(has(ui, "canon-untaught", "superchoice"));
  assert.ok(!has(ui, "canon-untaught", "superproject"), "superproject is taught");
  assert.ok(!has(P.check("Open the document.", { kind: "ui", canon }), "canon-untaught"), "an ordinary word with a page is not canon in use");
  assert.ok(!has(P.check("Make a superchoice.", { kind: "doc", canon }), "canon-untaught"));
  assert.ok(has(P.check("Make a superchoice.", { kind: "message", canon }), "canon-untaught"));
  // The config's canon loads by default.
  assert.ok(P.loadCanon().includes("superchoice"));
});

test("a glossary that lists terms comma separated is read too", () => {
  const terms = Array.from({ length: 25 }, (_, i) => `term${i}`).join(", ");
  assert.equal(P.canonTermsFrom(`## Words\n\nIntro sentence.\n\n${terms}\n`).length, 25);
});

test("doc mode skips frontmatter, code, inline code, MDX components and link targets, and keeps link text", () => {
  const md = [
    "---", "title: A page with --force in it", "---",
    "import Thing from '@site/src/Thing';",
    "", "# Heading with a very long run of words that would be far too long as any label at all", "",
    "```bash", "node run.mjs --force STATE.md", "```",
    "<Admonition type=\"tip\">", "</Admonition>",
    ":::tip",
    "Run `STATE.md` here. Read [the frontier page](https://x.example/frontier/page.md) now.",
    "    indented code --flag",
  ].join("\n");
  const fs = P.check(md, { kind: "doc" });
  assert.deepEqual(fs.map((f) => [f.rule, f.words, f.line]), [["jargon", "frontier", 14]]);
  assert.deepEqual(P.proseOf("- [ ] Tap the card\n| a | b |\n|---|---|\n| Tap it | Done |").map((u) => u.text), ["Tap the card", "a", "b", "Tap it", "Done"]);
});

test("a code span that wraps onto the next line is code on both lines ", () => {
  const md = "Run the dry run with `node .agents/lib/install-skill.mjs --dry-run\n--plugin cw` and read what it says.\n";
  assert.deepEqual(P.check(md, { kind: "doc" }), []);
  assert.deepEqual(P.proseOf(md).map((u) => u.text), ["Run the dry run with", "and read what it says."]);
  // A span over three lines: the middle line is all code.
  assert.deepEqual(P.proseOf("Open `a\n--force b\nc` now.").map((u) => u.text), ["Open", "now."]);
  // A lone backtick with no close in its paragraph stays literal, and a blank line ends the paragraph.
  assert.deepEqual(P.proseOf("Tap the ` key.\n\nThen tap `Done`.").map((u) => u.text), ["Tap the ` key.", "Then tap ."]);
});

test("a stray backtick stays in its own list item, heading or table row (supersuit-dev#7816)", () => {
  const texts = (md) => P.proseOf(md).map((u) => u.text);
  // It used to open a span that closed at the next item's first backtick, so the code there was read as prose.
  assert.deepEqual(P.check("1. Read the `file.\n2. Run `notify --words-file a.txt` now.", { kind: "doc" }), []);
  assert.deepEqual(texts("1. Read the `file.\n2. Run `x --force` now."), ["Read the `file.", "Run now."]);
  assert.deepEqual(texts("- Read the `file\n  and stop.\n  - Run `x --force` now."), ["Read the `file", "and stop.", "Run now."]);
  assert.deepEqual(texts("> - Read the `file.\n> - Run `x --force` now."), ["Read the `file.", "Run now."]);
  assert.deepEqual(texts("Read the `file.\n## Run `x --force` now"), ["Read the `file.", "Run now"]);
  assert.deepEqual(texts("## Read the `file\nRun `x --force` now."), ["Read the `file", "Run now."]);
  assert.deepEqual(texts("| Read the ` key |\n|---|\n| Run `x --force` now |"), ["Read the ` key", "Run now"]);
  assert.deepEqual(texts("Read the ` key.\n| Name |\n|---|\n| Run `x --force` now |"), ["Read the ` key.", "Name", "Run now"]);
  // A span that wraps inside one item is still code, and so is a wrapped line that opens with a flag or a pipe.
  assert.deepEqual(texts("- Run `x\n  --force` now.\n- Stop."), ["Run", "now.", "Stop."]);
  assert.deepEqual(texts("Run `cat a\n| sort` now."), ["Run", "now."]);
  // A fenced block inside a quote stays code, a list in it included.
  assert.deepEqual(texts("> ```yaml\n> - run --force a.txt\n> ```\n\nStop."), ["Stop."]);
});

test("every finding says its rule, the words, and a plain fix", () => {
  for (const f of P.check("Open the repo and edit STATE.md, then run it with --force because the card is sent by the outbox.", { kind: "ui" })) {
    assert.ok(P.RULE_IDS.includes(f.rule), f.rule);
    assert.ok(f.words && f.fix && f.text, JSON.stringify(f));
  }
});

test("the rules are data: a word added to the rule file is found with no code change", () => {
  assert.ok(P.RULES.jargon.words.some((w) => w.word === "frontier"));
  assert.ok(Array.isArray(P.RULES.passive.allow) && P.RULES.limits.instruction === 20 && P.RULES.limits.description === 25 && P.RULES.limits.label === 6);
});

test("the ratchet: only a finding not in the baseline fails, and the baseline only shrinks", () => {
  const a = { "x.md": P.check("Open the repo.\nThe card is sent.", { kind: "doc" }) };
  const base = P.tally(a);
  assert.deepEqual(P.newFindings(a, base), []);
  const b = { "x.md": P.check("Open the repo.\nThe card is sent.\nUse the slug.", { kind: "doc" }) };
  assert.deepEqual(P.newFindings(b, base).map((f) => f.words), ["slug"]);
  // A moved line is not new: the fingerprint carries no line number.
  assert.deepEqual(P.newFindings({ "x.md": P.check("\n\nThe card is sent.\nOpen the repo.", { kind: "doc" }) }, base), []);
  // The same finding twice is two findings.
  assert.equal(P.newFindings({ "x.md": P.check("Open the repo.\nOpen the repo.\nThe card is sent.", { kind: "doc" }) }, base).length, 1);
  const fixed = { "x.md": P.check("Open the repo.", { kind: "doc" }) };
  assert.equal(P.fixedCount(fixed, base), 1);
  const s = P.shrink(base, fixed);
  assert.deepEqual(s.added, []);
  assert.equal(Object.keys(s.baseline["x.md"]).length, 1);
  assert.deepEqual(P.shrink(base, b).added.map((f) => f.words), ["slug"], "shrink names a new finding instead of adding it");
  assert.ok(!Object.keys(P.shrink(base, b).baseline["x.md"]).some((k) => k.includes("slug")), "the next baseline never holds a new finding, even when a caller writes it anyway");
  assert.equal(P.shrink({ "other.md": { k: 1 } }, fixed).baseline["other.md"].k, 1, "a file not scanned keeps its entries");
});

// a deleted file is never scanned, so "a file not scanned keeps its entries" kept its findings in the baseline
// forever. The caller says which files still exist; a gone one's entries are dropped, an unscanned one's kept.
test("shrink drops the entries of a file that no longer exists, and keeps one that exists but was not scanned", () => {
  const old = { "gone.md": { k: 1 }, "other.md": { k: 1 }, "x.md": { k: 1 } };
  const s = P.shrink(old, { "x.md": [] }, { exists: (f) => f !== "gone.md" });
  assert.equal(s.baseline["gone.md"], undefined, "a deleted file's entries leave the baseline");
  assert.equal(s.baseline["other.md"].k, 1, "a file that exists but was not scanned keeps its entries");
  assert.equal(s.baseline["x.md"], undefined, "a scanned file with no findings has no entry");
});

const run = (args, input) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", input });

test("the CLI: check exits 1 with findings, 0 clean, and --json gives the findings", () => {
  assert.equal(run(["check", "-", "--kind", "ui"], "Pluma starts it").status, 0);
  const r = run(["check", "-", "--kind", "message", "--json"], "Open the repo.");
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout)[0].words, "repo");
  assert.equal(run(["check", "-", "--kind", "nope"], "x").status, 2);
});

test("the CLI: check --against fails only on what the old version did not have", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "plain-english-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "old.md"), "Open the repo.\n");
  writeFileSync(join(dir, "new.md"), "Open the repo.\nTap it.\n");
  assert.equal(run(["check", join(dir, "new.md"), "--against", join(dir, "old.md")]).status, 0);
  writeFileSync(join(dir, "new.md"), "Open the repo.\nUse the slug.\n");
  assert.equal(run(["check", join(dir, "new.md"), "--against", join(dir, "old.md")]).status, 1);
  assert.equal(run(["check", join(dir, "new.md"), "--against", join(dir, "missing.md")]).status, 1, "a new page has no old version: every finding counts");
});

test("the CLI: baseline writes, ratchet passes on it, refuses a new finding, and baseline will not grow", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "plain-english-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const page = join(dir, "docs", "a.md");
  const B = join(dir, "b.json");
  mkdirSync(join(dir, "docs"), { recursive: true });
  writeFileSync(page, "Open the repo.\n");
  assert.equal(run(["baseline", "--baseline", B, join(dir, "docs")]).status, 0);
  assert.ok(existsSync(B));
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(B, "utf8"))), ["docs/a.md"]);
  assert.equal(run(["ratchet", "--baseline", B, join(dir, "docs")]).status, 0);
  writeFileSync(page, "Open the repo.\nUse the slug.\n");
  assert.equal(run(["ratchet", "--baseline", B, join(dir, "docs")]).status, 1);
  assert.equal(run(["baseline", "--baseline", B, join(dir, "docs")]).status, 1, "baseline refuses to grow");
  writeFileSync(page, "Tap it.\n");
  const r = run(["ratchet", "--baseline", B, join(dir, "docs")]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /1 baseline finding is fixed/);
  assert.equal(run(["baseline", "--baseline", B, join(dir, "docs")]).status, 0);
  assert.deepEqual(JSON.parse(readFileSync(B, "utf8")), {});
  const c = run(["count", "--json", join(dir, "docs")]);
  assert.equal(JSON.parse(c.stdout).total, 0);
});

test("an allowed passive is allowed with a not in it, and a signed-out state is a state", () => {
  for (const ok of ["The inbox is not turned on yet.", "This phone is signed out."]) assert.ok(!has(P.check(ok, { kind: "message" }), "passive-voice"), ok);
  assert.ok(has(P.check("The card is not sent.", { kind: "message" }), "passive-voice", "is not sent"));
});

test("appliesTo: on for Pluma's own documents (audience freeda or self), never for human writing", () => {
  const doc = (fm) => `---\n${fm}\n---\n\nBody.\n`;
  assert.equal(P.appliesTo(doc("audience: freeda")).on, true);
  assert.equal(P.appliesTo(doc("audience: self\nkind: spec")).on, true);
  assert.equal(P.appliesTo(doc("audience: self\nvoice: pluma")).on, true);
  for (const off of ["audience: wilson-fong", "audience: \"an investor\"", "audience: self\nvoice: operator", "audience: self\nkind: draft", "audience: freeda\nkind: transcript", "title: x", "audience: self\nplain-english: off"]) {
    assert.equal(P.appliesTo(doc(off)).on, false, off);
  }
  assert.equal(P.appliesTo(doc("audience: an investor\nplain-english: on")).on, true, "plain-english: on decides outright");
  assert.equal(P.appliesTo("No frontmatter at all.").on, false);
});

test("the CLI: --root makes a baseline's keys relative to a repo, so a wiki's baseline can live in the workspace", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "plain-english-root-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "wiki", "docs"), { recursive: true }); mkdirSync(join(dir, "ws"));
  writeFileSync(join(dir, "wiki", "docs", "a.md"), "Open the repo.\n");
  const B = join(dir, "ws", "wiki.baseline.json");
  assert.equal(run(["baseline", "--baseline", B, "--root", join(dir, "wiki"), join(dir, "wiki", "docs")]).status, 0);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(B, "utf8"))), ["docs/a.md"]);
  assert.equal(run(["ratchet", "--baseline", B, "--root", join(dir, "wiki"), join(dir, "wiki", "docs")]).status, 0);
});

// Through the CLI: delete a page, run baseline again, and its findings are gone from the baseline.
test("the CLI: baseline drops a deleted page's findings", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "plain-english-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const B = join(dir, "b.json");
  mkdirSync(join(dir, "docs"), { recursive: true });
  writeFileSync(join(dir, "docs", "a.md"), "Open the repo.\n");
  writeFileSync(join(dir, "docs", "b.md"), "Use the slug.\n");
  assert.equal(run(["baseline", "--baseline", B, join(dir, "docs")]).status, 0);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(B, "utf8"))), ["docs/a.md", "docs/b.md"]);
  rmSync(join(dir, "docs", "b.md"));
  assert.equal(run(["baseline", "--baseline", B, join(dir, "docs")]).status, 0);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(B, "utf8"))), ["docs/a.md"]);
});

// "is not Unauthorized Persistence" read as passive voice. A capitalized word
// after a form of "be" is a name (a rule, a product), and a name is not a past participle.
test("a capitalized name after is not is not a passive", () => {
  for (const ok of ["That is not Unauthorized Persistence.", "This rule is Unauthorized Persistence.", "It is not Redacted Mode."]) {
    assert.ok(!has(P.check(ok, { kind: "message" }), "passive-voice"), ok);
  }
  assert.ok(has(P.check("The file is not unauthorized.", { kind: "message" }), "passive-voice", "is not unauthorized"));
});

test("a product's own jargon word, added by extendRules, fires with its own fix", () => {
  const one = P.check("Open the frapp on your phone.", { kind: "message" }).find((f) => f.rule === "jargon" && f.words === "frapp");
  const many = P.check("Pluma lists your frapps.", { kind: "message" }).find((f) => f.rule === "jargon" && f.words === "frapps");
  assert.ok(one && many, "both spellings are found");
  assert.equal(one.fix, 'say "supertool"');
  assert.equal(many.fix, 'say "supertools"');
});

// a unit of measure ("dBm") matched the code-name shape, lowercase then
// a capital, and a new skill's dry run refused it as a code name. Units are listed as real words; a code name still fires.
test("a unit of measure is not a code name, and a real code name still is", () => {
  for (const ok of ["The agent reads the signal strength in dBm.", "The battery holds 5000 mAh.", "It used 12 kWh last month.", "The radio runs at 433 kHz."]) {
    assert.ok(!has(P.check(ok, { kind: "doc" }), "jargon"), ok);
  }
  const code = P.check("The agent reads the signalStrength value.", { kind: "doc" }).filter((f) => f.rule === "jargon");
  assert.deepEqual(code.map((f) => f.words), ["signalStrength"]);
});

test("a baseline names a file with forward slashes on Windows too", () => {
  assert.equal(baselineKey("C:\\repo", "C:\\repo\\docs\\a b\\x.md", win32), "docs/a b/x.md");
  assert.equal(baselineKey("/repo", "/repo/docs/x.md", posix), "docs/x.md");
});
