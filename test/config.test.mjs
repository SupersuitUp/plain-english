// The package is general: nothing in its defaults names one product, every product word comes in through config, and a
// config never holds a secret.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { check, createChecker, extendRules, DEFAULT_RULES, appliesTo, canonTermsFrom } from "../src/index.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const has = (fs, rule, words) => fs.some((f) => f.rule === rule && (words === undefined || f.words === words));

test("the shipped code and rules name no product, agent or person", () => {
  const files = [...readdirSync(join(ROOT, "src")).map((f) => join(ROOT, "src", f)), join(ROOT, "bin", "plain-english.mjs")];
  for (const f of files) assert.doesNotMatch(readFileSync(f, "utf8"), /supersuit-dev|pluma|freeda|frapp|helm\b|gary|wilson/i, f);
});

test("the default checker knows no product words: no namespaced skill, no product jargon, no canon", () => {
  assert.ok(!has(check("The supersuit:run-a-review skill does it.", { kind: "message" }), "jargon"), "a namespaced skill is a product's pattern");
  assert.ok(!has(check("Open the frapp.", { kind: "message" }), "jargon"));
  assert.ok(!has(check("Pluma runs send-message on it.", { kind: "message" }), "jargon"), "a bare skill name is jargon only when a caller names it");
  assert.deepEqual(check("Make a superchoice.", { kind: "ui" }), []);
  // The generic rules still hold.
  assert.ok(has(check("Open the repo.", { kind: "message" }), "jargon", "repo"));
  assert.ok(has(check("Tap Save, then open the list.", { kind: "message" }), "one-step"));
});

test("defaults speak of the reader and the agent, and a config names them", () => {
  const [f] = check("Make a superchoice.", { kind: "ui", canon: ["superchoice"] });
  assert.equal(f.fix, "\"superchoice\" is a defined term the reader may not know: use plain words for it, or teach the term first");
  const [p] = check("The card is sent.", { kind: "message" }).filter((x) => x.rule === "passive-voice");
  assert.match(p.fix, /the app sends it/);
  const mine = createChecker({ canonMessage: (t) => `teach ${t}`, passiveFix: "name who sends it" });
  assert.equal(mine.check("Make a superchoice.", { kind: "ui", canon: ["superchoice"] })[0].fix, "teach superchoice");
  assert.equal(mine.check("The card is sent.", { kind: "message" }).find((x) => x.rule === "passive-voice").fix, "name who sends it");
  assert.equal(appliesTo("---\naudience: agent\n---\nx").why, "audience: agent is the agent writing for the next session");
  assert.equal(appliesTo("---\naudience: pluma\n---\nx").on, false, "an agent the config did not name is a person");
  const named = createChecker({ agent: { name: "Ada", readers: ["ada"], voices: ["ada"] } });
  assert.equal(named.appliesTo("---\naudience: ada\n---\nx").on, true);
  assert.equal(named.appliesTo("---\naudience: ada\nvoice: bob\n---\nx").on, false);
});

test("a config that holds a secret is refused", () => {
  assert.throws(() => createChecker({ apiKey: "x" }), /never holds a secret/);
  assert.throws(() => createChecker({ agent: { token: "x" } }), /config\.agent\.token/);
});

test("extendRules adds to the defaults, replaces an entry with the same id or word in place, and keeps the rest", () => {
  const r = extendRules(DEFAULT_RULES, { limits: { label: 8 }, instructionVerbs: ["tap", "unfurl"], jargon: { words: [{ word: "repo", fix: "say project" }, { word: "sku", fix: "say item" }] } });
  assert.equal(r.limits.label, 8);
  assert.equal(r.limits.instruction, DEFAULT_RULES.limits.instruction);
  assert.equal(r.instructionVerbs.filter((v) => v === "tap").length, 1, "a string already there is not added twice");
  assert.equal(r.instructionVerbs.at(-1), "unfurl");
  const repoAt = DEFAULT_RULES.jargon.words.findIndex((w) => w.word === "repo");
  assert.equal(r.jargon.words[repoAt].fix, "say project", "replaced in place");
  assert.equal(r.jargon.words.at(-1).word, "sku");
  assert.equal(DEFAULT_RULES.jargon.words[repoAt].fix, "say \"project\" or name what it holds", "the defaults are untouched");
  assert.ok(has(createChecker({ rules: r }).check("Pick the sku.", { kind: "message" }), "jargon", "sku"));
});

test("canon: a config's terms, a glossary file, and the everyday filter", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pe-canon-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "g.md"), "- superchoice, superchoices: /concepts/superchoice\n- workspace: /concepts/workspace\n");
  const c = createChecker({ canonFiles: [join(dir, "missing.md"), join(dir, "g.md")], isEveryday: (w) => w === "workspace" });
  assert.deepEqual(c.loadCanon(), ["superchoices", "superchoice"]);
  assert.deepEqual(canonTermsFrom("- workspace: /w\n"), ["workspace"], "with no filter every listed term is canon");
  assert.deepEqual(createChecker({ canon: ["Widget", "gizmo"] }).loadCanon(), ["widget", "gizmo"]);
});

test("the command: --rules adds a product's words, --skills names bare commands", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pe-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "extra.json"), JSON.stringify({ jargon: { words: [{ word: "sku", fix: "say item" }] } }));
  const run = (args, input) => spawnSync(process.execPath, [join(ROOT, "bin", "plain-english.mjs"), ...args], { encoding: "utf8", input });
  assert.equal(run(["check", "-", "--kind", "message"], "Pick the sku.").status, 0);
  const r = run(["check", "-", "--kind", "message", "--json", "--rules", join(dir, "extra.json")], "Pick the sku.");
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout)[0].fix, "say item");
  assert.equal(run(["check", "-", "--kind", "message", "--skills", "send-message"], "Run send-message now.").status, 1);
  assert.equal(run([]).status, 0, "no command prints the usage");
  assert.equal(run(["nope"]).status, 2);
});
